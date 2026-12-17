import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, getJson, useApi } from "./api";

function respond(body: unknown, status = 200) {
	return vi.fn(async () => new Response(JSON.stringify(body), { status }));
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("getJson", () => {
	it("returns the parsed body", async () => {
		const fetch = respond({ total: 9032 });
		vi.stubGlobal("fetch", fetch);
		await expect(getJson<{ total: number }>("/api/meta")).resolves.toEqual({ total: 9032 });
		expect(fetch).toHaveBeenCalledWith("/api/meta", expect.anything());
	});

	it("carries the API's own message and status on an error", async () => {
		vi.stubGlobal("fetch", respond({ error: "A month is written YYYY-MM." }, 400));
		const error = await getJson("/api/months/12-2026").catch((e: unknown) => e);
		expect(error).toBeInstanceOf(ApiError);
		expect(error).toMatchObject({
			kind: "http",
			status: 400,
			message: "A month is written YYYY-MM.",
		});
	});

	it("says when the network fails", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => {
				throw new TypeError("Failed to fetch");
			}),
		);
		await expect(getJson("/api/meta")).rejects.toMatchObject({ kind: "network", status: null });
	});

	it("says when the body is not JSON", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => new Response("<html>", { status: 200 })),
		);
		await expect(getJson("/api/meta")).rejects.toMatchObject({ kind: "invalid", status: 200 });
	});
});

describe("useApi", () => {
	it("is loading, then has data", async () => {
		vi.stubGlobal("fetch", respond({ total: 4006 }));
		const { result } = renderHook(() => useApi<{ total: number }>("/api/overview"));
		expect(result.current).toEqual({ data: null, path: null, error: null, loading: true });
		await waitFor(() => expect(result.current.loading).toBe(false));
		expect(result.current).toEqual({
			data: { total: 4006 },
			path: "/api/overview",
			error: null,
			loading: false,
		});
	});

	it("is loading, then has an error", async () => {
		vi.stubGlobal("fetch", respond({ error: "There are no records yet." }, 404));
		const { result } = renderHook(() => useApi("/api/overview"));
		await waitFor(() => expect(result.current.loading).toBe(false));
		expect(result.current.data).toBeNull();
		expect(result.current.error).toMatchObject({
			status: 404,
			message: "There are no records yet.",
		});
	});

	it("loads again when the path changes", async () => {
		const fetch = vi.fn(
			async (path: string) => new Response(JSON.stringify({ path }), { status: 200 }),
		);
		vi.stubGlobal("fetch", fetch);
		const { result, rerender } = renderHook(({ path }) => useApi<{ path: string }>(path), {
			initialProps: { path: "/api/months/2026-11" },
		});
		await waitFor(() => expect(result.current.data?.path).toBe("/api/months/2026-11"));
		rerender({ path: "/api/months/2026-12" });
		await waitFor(() => expect(result.current.data?.path).toBe("/api/months/2026-12"));
		expect(fetch).toHaveBeenCalledTimes(2);
	});

	// The second answer is held back until released, so the state between the two can be read.
	function slowSecond() {
		let release = () => {};
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		let calls = 0;
		vi.stubGlobal(
			"fetch",
			vi.fn(async (path: string) => {
				calls += 1;
				if (calls > 1) await held;
				return new Response(JSON.stringify({ path }), { status: 200 });
			}),
		);
		return () => release();
	}

	it("clears the last answer while a new path loads", async () => {
		const release = slowSecond();
		const { result, rerender } = renderHook(({ path }) => useApi<{ path: string }>(path), {
			initialProps: { path: "/api/records?page=1" },
		});
		await waitFor(() => expect(result.current.loading).toBe(false));
		rerender({ path: "/api/records?page=2" });
		await waitFor(() => expect(result.current.loading).toBe(true));
		expect(result.current.data).toBeNull();
		release();
		await waitFor(() => expect(result.current.path).toBe("/api/records?page=2"));
	});

	it("with keep, holds the last answer and its path while a new path loads", async () => {
		const release = slowSecond();
		const { result, rerender } = renderHook(
			({ path }) => useApi<{ path: string }>(path, { keep: true }),
			{ initialProps: { path: "/api/records?page=1" } },
		);
		await waitFor(() => expect(result.current.loading).toBe(false));
		rerender({ path: "/api/records?page=2" });
		await waitFor(() => expect(result.current.loading).toBe(true));
		expect(result.current.data).toEqual({ path: "/api/records?page=1" });
		expect(result.current.path).toBe("/api/records?page=1");
		release();
		await waitFor(() => expect(result.current.loading).toBe(false));
		expect(result.current).toEqual({
			data: { path: "/api/records?page=2" },
			path: "/api/records?page=2",
			error: null,
			loading: false,
		});
	});
});
