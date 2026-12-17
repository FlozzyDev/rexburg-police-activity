import { env, exports } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { loadSample } from "../test/sample-records";
import indexHtml from "../web/index.html?raw";
import staticHeaders from "../web/public/_headers?raw";
import { MAX_QUERY_STRING, SECURITY_HEADERS } from "./api/protect";
import { upsertSourceFile } from "./db/store";

const call = (path: string, init?: RequestInit) =>
	exports.default.fetch(`http://app.test${path}`, init);

const ROUTES = [
	"/api/overview",
	"/api/meta",
	"/api/months/2026-01",
	"/api/data/2026",
	"/api/health",
	"/api/status",
];

beforeEach(async () => {
	await loadSample(env.DB);
});

describe("read-only", () => {
	it("answers every method but GET and HEAD with 405 and Allow, on every route", async () => {
		for (const path of [...ROUTES, "/api/nothing"])
			for (const method of ["POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) {
				const res = await call(path, {
					method,
					body: method === "OPTIONS" ? undefined : "{}",
				});
				expect(res.status, `${method} ${path}`).toBe(405);
				expect(res.headers.get("Allow")).toBe("GET, HEAD");
			}
	});

	it("answers HEAD like GET, without a body", async () => {
		const res = await call("/api/meta", { method: "HEAD" });
		expect(res.status).toBe(200);
		expect(await res.text()).toBe("");
	});

	it("has no address that starts a check or an ingest, and no live query routes", async () => {
		for (const path of [
			"/api/records",
			"/api/summary",
			"/api/export.csv",
			"/api/export.json",
			"/api/check",
			"/api/ingest",
			"/api/scheduled",
			"/api/queue",
			"/api/run",
			"/api/refresh",
			"/api/admin",
		]) {
			const res = await call(path);
			expect(res.status, path).toBe(404);
			expect(await res.json()).toEqual({ error: "There is no such address." });
		}
		const { results } = await env.DB.prepare("SELECT COUNT(*) AS n FROM ingest_runs").all<{
			n: number;
		}>();
		expect(results[0]?.n).toBe(0);
	});
});

it("refuses a query string longer than the limit before reading it", async () => {
	const res = await call(`/api/meta?q=${"a".repeat(MAX_QUERY_STRING)}`);
	expect(res.status).toBe(414);
	expect(await res.json()).toEqual({
		error: `A query string can be at most ${MAX_QUERY_STRING} characters.`,
	});
	expect((await call(`/api/meta?q=${"a".repeat(90)}`)).status).toBe(200);
});

// The Worker answers only /api/*; static files get their headers from web/public/_headers.
function headerBlocks(text: string): Map<string, Record<string, string>> {
	const blocks = new Map<string, Record<string, string>>();
	let current: Record<string, string> = {};
	for (const line of text.split("\n")) {
		if (line.trim() === "") continue;
		if (!/^\s/.test(line)) {
			current = {};
			blocks.set(line.trim(), current);
			continue;
		}
		const at = line.indexOf(":");
		current[line.slice(0, at).trim()] = line.slice(at + 1).trim();
	}
	return blocks;
}

async function sha256Base64(text: string): Promise<string> {
	const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
	return btoa(String.fromCharCode(...new Uint8Array(digest)));
}

describe("headers", () => {
	it("puts the security headers on API and error responses, and sets no cookie", async () => {
		for (const path of [...ROUTES, "/api/nothing", "/api/months/bad", "/api/data/2024"]) {
			const res = await call(path);
			const h = res.headers;
			for (const [name, value] of Object.entries(SECURITY_HEADERS))
				expect(h.get(name), `${path} ${name}`).toBe(value);
			expect(h.get("X-Content-Type-Options")).toBe("nosniff");
			expect(h.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
			expect(h.get("Permissions-Policy")).toBe("camera=(), microphone=(), geolocation=()");
			expect(h.get("X-Frame-Options")).toBe("DENY");
			expect(h.get("Cross-Origin-Opener-Policy")).toBe("same-origin");
			expect(h.get("Set-Cookie")).toBeNull();
			expect(h.get("Access-Control-Allow-Origin")).toBe("*");
			expect(h.get("Access-Control-Allow-Credentials")).toBeNull();
		}
	});

	it("gives static files the same headers, and long caching only to hashed assets", () => {
		const blocks = headerBlocks(staticHeaders);
		expect([...blocks.keys()]).toEqual(["/*", "/assets/*"]);
		expect(blocks.get("/*")).toEqual(SECURITY_HEADERS);
		expect(blocks.get("/assets/*")).toEqual({
			"Cache-Control": "public, max-age=31536000, immutable",
		});
	});

	it("allows by hash every inline script in web/index.html, and no other", async () => {
		const inline = [...indexHtml.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1] ?? "");
		expect(inline.length).toBeGreaterThan(0);
		const csp = SECURITY_HEADERS["Content-Security-Policy"] ?? "";
		const allowed = [...csp.matchAll(/'sha256-([^']+)'/g)].map((m) => m[1]);
		const hashes = await Promise.all(inline.map(sha256Base64));
		expect(allowed.sort()).toEqual(hashes.sort());
		expect(csp).not.toContain("unsafe-inline");
	});
});

it("shows no bucket keys, hashes or internal details on /api/status", async () => {
	await upsertSourceFile(env.DB, {
		url: "https://aptg.co/LTBGZD",
		label: "2026 November Daily Activity Report",
		etag: '"f6242f"',
		lastModified: "Tue, 01 Dec 2026 14:50:32 GMT",
		sha256: "5ecre7hash",
		created: null,
		rangeFrom: "2026-11-01",
		rangeTo: "2026-11-30",
		statedTotal: 327,
		firstDate: null,
		lastDate: null,
		newClassifications: [],
		possibleClassifications: [],
		markedDuplicates: 0,
		r2Key: "reports/5ecre7hash.pdf",
		firstSeen: "2026-12-07T14:01:00Z",
		lastChecked: "2026-12-14T14:01:00Z",
		status: "ok",
	});
	const text = await (await call("/api/status")).text();
	expect(text).toContain("2026 November Daily Activity Report");
	for (const secret of ["5ecre7hash", "reports/", "f6242f", "rexburg-police-reports"])
		expect(text).not.toContain(secret);
});
