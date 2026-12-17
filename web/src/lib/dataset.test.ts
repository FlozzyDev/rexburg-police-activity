import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { YearData } from "../../../src/api/types";
import { forgetYears, loadReports, useDataset, yearsBetween } from "./dataset";

const MONTHS = ["2024-01", "2024-12", "2026-01", "2026-12"].map((month) => ({ month, count: 1 }));

function year(y: string): YearData {
	return {
		year: y,
		months: [
			{
				month: `${y}-01`,
				reports: [
					{ id: `${y}a`, date: `${y}-01-02`, classification: "", group: "other", synopsis: "" },
				],
			},
		],
	};
}

afterEach(() => {
	forgetYears();
	vi.unstubAllGlobals();
});

describe("yearsBetween", () => {
	it("names only the years with reports that the dates reach", () => {
		expect(yearsBetween(MONTHS, "2025-12-16", undefined)).toEqual(["2026"]);
		expect(yearsBetween(MONTHS, "2024-12-31", "2026-01-01")).toEqual(["2024", "2026"]);
		expect(yearsBetween(MONTHS, undefined, undefined)).toEqual(["2024", "2026"]);
		expect(yearsBetween(MONTHS, "2025-01-01", "2025-12-31")).toEqual([]);
	});
});

describe("loadReports", () => {
	it("asks for each year once and keeps the date order", async () => {
		const fetch = vi.fn(async (path: string) => new Response(JSON.stringify(year(path.slice(-4)))));
		vi.stubGlobal("fetch", fetch);
		const [first, again] = await Promise.all([
			loadReports(["2024", "2026"]),
			loadReports(["2026"]),
		]);
		expect(first.map((r) => r.id)).toEqual(["2024a", "2026a"]);
		expect(again.map((r) => r.id)).toEqual(["2026a"]);
		await loadReports(["2024"]);
		expect(fetch.mock.calls.map(([path]) => path)).toEqual(["/api/data/2024", "/api/data/2026"]);
	});

	it("asks again for a year that failed", async () => {
		const fetch = vi
			.fn()
			.mockResolvedValueOnce(new Response(JSON.stringify({ error: "Busy." }), { status: 503 }))
			.mockResolvedValue(new Response(JSON.stringify(year("2026"))));
		vi.stubGlobal("fetch", fetch);
		await expect(loadReports(["2026"])).rejects.toThrow("Busy.");
		expect((await loadReports(["2026"])).map((r) => r.id)).toEqual(["2026a"]);
		expect(fetch).toHaveBeenCalledTimes(2);
	});
});

describe("useDataset", () => {
	it("takes a 404 as a year with no reports, asked for once", async () => {
		const fetch = vi.fn(
			async () => new Response(JSON.stringify({ error: "No reports." }), { status: 404 }),
		);
		vi.stubGlobal("fetch", fetch);
		const { result } = renderHook(() => useDataset(["2025"]));
		await waitFor(() => expect(result.current.loading).toEqual([]));
		expect(result.current.failed).toEqual([]);
		expect(result.current.reports).toEqual([]);
		expect(await loadReports(["2025"])).toEqual([]);
		expect(fetch).toHaveBeenCalledTimes(1);
	});

	it("is ready at once for a year already loaded elsewhere, added later", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(async (path: string) => new Response(JSON.stringify(year(path.slice(-4))))),
		);
		await loadReports(["2024"]);
		const { result, rerender } = renderHook(({ years }) => useDataset(years), {
			initialProps: { years: ["2026"] },
		});
		await waitFor(() => expect(result.current.loading).toEqual([]));
		rerender({ years: ["2024", "2026"] });
		expect(result.current.loading).toEqual([]);
		expect(result.current.reports.map((p) => p.report.id)).toEqual(["2024a", "2026a"]);
	});
});
