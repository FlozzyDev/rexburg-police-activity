import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import type { Env } from "../env";
import { callerKey, rateLimit } from "./protect";

// A fake limiter with the binding's rule: a key is allowed while its count is under the limit.
function app(limit: number) {
	const counts = new Map<string, number>();
	const API_LIMIT: RateLimit = {
		limit: async ({ key }) => {
			const count = (counts.get(key) ?? 0) + 1;
			counts.set(key, count);
			return { success: count <= limit };
		},
	};
	const handled = { count: 0 };
	const hono = new Hono<{ Bindings: Env }>();
	hono.use("/x", rateLimit);
	hono.get("/x", (c) => {
		handled.count++;
		return c.json({ ok: true });
	});
	const env = { API_LIMIT } as unknown as Env;
	const get = (ip?: string) =>
		hono.request("/x", { headers: ip ? { "CF-Connecting-IP": ip } : {} }, env);
	return { get, counts, handled };
}

describe("rateLimit", () => {
	it("answers 429 with Retry-After once a caller passes the limit, and does no work", async () => {
		const { get, handled } = app(120);
		const statuses: number[] = [];
		for (let i = 0; i < 130; i++) statuses.push((await get("203.0.113.7")).status);
		expect(statuses.slice(0, 120)).toEqual(Array(120).fill(200));
		expect(statuses.slice(120)).toEqual(Array(10).fill(429));
		expect(handled.count).toBe(120);

		const res = await get("203.0.113.7");
		expect(res.headers.get("Retry-After")).toBe("60");
		expect(await res.json()).toEqual({
			error: "Too many requests from this address. Try again in a minute.",
		});
	});

	it("counts each IPv4 address on its own", async () => {
		const { get } = app(2);
		for (let i = 0; i < 3; i++) await get("203.0.113.7");
		expect((await get("203.0.113.7")).status).toBe(429);
		expect((await get("203.0.113.8")).status).toBe(200);
	});

	it("counts two addresses in one IPv6 /64 together, and another /64 apart", async () => {
		const { get, counts } = app(2);
		expect((await get("2001:db8:1:2::1")).status).toBe(200);
		expect((await get("2001:0db8:0001:0002:ffff:eeee:dddd:cccc")).status).toBe(200);
		expect((await get("2001:db8:1:2:abcd::9")).status).toBe(429);
		expect((await get("2001:db8:1:3::1")).status).toBe(200);
		expect([...counts.keys()].sort()).toEqual(["2001:db8:1:2::/64", "2001:db8:1:3::/64"]);
	});

	it("limits requests with no address together under one key", async () => {
		const { get, counts } = app(3);
		const statuses: number[] = [];
		for (let i = 0; i < 5; i++) statuses.push((await get()).status);
		expect(statuses).toEqual([200, 200, 200, 429, 429]);
		expect([...counts.keys()]).toEqual(["no-address"]);
	});
});

describe("callerKey", () => {
	it("keeps an IPv4 address whole and cuts IPv6 to its /64", () => {
		expect(callerKey("198.51.100.20")).toBe("198.51.100.20");
		expect(callerKey("2001:DB8:0:0:1::5")).toBe("2001:db8:0:0::/64");
		expect(callerKey("2001:db8::")).toBe("2001:db8:0:0::/64");
		expect(callerKey("::1")).toBe("0:0:0:0::/64");
		expect(callerKey("fe80:1:2:3:4:5:6:7")).toBe("fe80:1:2:3::/64");
		expect(callerKey(undefined)).toBe("no-address");
		expect(callerKey("")).toBe("no-address");
	});

	it("keys an IPv4-mapped address by its IPv4 address", () => {
		expect(callerKey("::ffff:203.0.113.7")).toBe("203.0.113.7");
		expect(callerKey("0:0:0:0:0:FFFF:203.0.113.7")).toBe("203.0.113.7");
		expect(callerKey("64:ff9b::203.0.113.7")).toBe("64:ff9b:0:0::/64");
	});

	it("never throws: an address that does not parse shares the no-address key", () => {
		for (const bad of [
			"1:2:3:4:5:6:7::8:9",
			"1:2:3:4:5:6:7:8:9",
			"1:2:3",
			"1::2::3",
			":::",
			"12345::1",
			"g::1",
			"fe80::1%eth0",
			"203.0.113.256",
			"203.0.113",
			"not an address",
			"::ffff:999.1.1.1",
			"x".repeat(5000),
		])
			expect(callerKey(bad), bad.slice(0, 40)).toBe("no-address");
	});
});
