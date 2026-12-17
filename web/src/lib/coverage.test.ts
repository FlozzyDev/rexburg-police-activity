import { describe, expect, it } from "vitest";
import type { SourceFileStatus } from "../../../src/api/types";
import { coverageLayout, overlapRuns } from "./coverage";

const file = (
	label: string,
	first: string | null,
	last: string | null,
	header: [string, string] | null = first && last ? [first, last] : null,
): SourceFileStatus => ({
	label,
	url: `https://example.test/${label}`,
	from: header?.[0] ?? null,
	to: header?.[1] ?? null,
	firstDate: first,
	lastDate: last,
	newClassifications: [],
	possibleClassifications: [],
	markedDuplicates: 0,
	statedTotal: 10,
	status: "ok",
	lastRead: null,
});

const months = (year: string, n: number) =>
	Array.from({ length: n }, (_, i) => ({
		month: `${year}-${String(i + 1).padStart(2, "0")}`,
		count: 5,
	}));

describe("coverageLayout", () => {
	// The real shape: a whole 2024, nothing for 2025, a "2025" file whose header asks for all of
	// 2026 but whose rows stop in March, and monthly files.
	const files = [
		file("2026 May", "2026-05-01", "2026-05-31"),
		file("2025", "2026-01-01", "2026-03-16", ["2026-01-01", "2026-12-31"]),
		file("2026 January", "2026-01-01", "2026-01-31"),
		file("2024", "2024-01-01", "2024-12-31"),
		file("Refused", null, null, ["2026-11-01", "2026-11-30"]),
	];
	const layout = coverageLayout(files, [...months("2024", 12), ...months("2026", 12)], {
		first: "2024-01-01",
		last: "2026-12-15",
	});
	const days = 366 + 365 + 349;

	it("ends the span at the last report and places bars by their rows' dates, oldest first", () => {
		expect(layout?.span).toEqual({ from: "2024-01-01", to: "2026-12-15" });
		const bars = layout?.bars ?? [];
		expect(bars.map((b) => b.file.label)).toEqual(["2024", "2026 January", "2025", "2026 May"]);
		expect(bars[0]?.left).toBe(0);
		expect(bars[0]?.width).toBeCloseTo(366 / days, 10);
		const ytd = bars[2];
		expect(ytd).toMatchObject({ from: "2026-01-01", to: "2026-03-16" });
		expect(ytd?.left).toBeCloseTo((366 + 365) / days, 10);
		expect(ytd?.width).toBeCloseTo((31 + 28 + 16) / days, 10);
	});

	it("leaves the unpublished year as one band", () => {
		expect(layout?.unpublished).toHaveLength(1);
		expect(layout?.unpublished[0]).toMatchObject({ from: "2025-01-01", to: "2025-12-31" });
		expect(layout?.unpublished[0]?.left).toBeCloseTo(366 / days, 10);
		expect(layout?.unpublished[0]?.width).toBeCloseTo(365 / days, 10);
	});

	it("finds overlaps from the rows' dates, not the header ranges", () => {
		expect(layout?.overlaps.map(({ from, to, files }) => ({ from, to, files }))).toEqual([
			{ from: "2026-01-01", to: "2026-01-31", files: 2 },
		]);
	});

	it("ticks each year from its first day", () => {
		expect(layout?.years.map((y) => y.year)).toEqual(["2024", "2025", "2026"]);
		expect(layout?.years[0]?.left).toBe(0);
	});

	it("gives a file of one day one day's width", () => {
		const one = coverageLayout([file("Day", "2026-03-04", "2026-03-04")], months("2026", 3), {
			first: "2026-03-01",
			last: "2026-03-10",
		});
		expect(one?.bars[0]?.left).toBeCloseTo(3 / 10, 10);
		expect(one?.bars[0]?.width).toBeCloseTo(1 / 10, 10);
		expect(one?.unpublished).toEqual([]);
		expect(one?.overlaps).toEqual([]);
	});

	it("is null with nothing to place", () => {
		expect(coverageLayout([file("Undated", null, null)], [], null)).toBeNull();
	});
});

describe("overlapRuns", () => {
	it("splits runs where the number of files changes and joins touching runs of the same count", () => {
		const runs = overlapRuns([
			{ from: "2026-01-01", to: "2026-01-31" },
			{ from: "2026-01-10", to: "2026-01-20" },
			{ from: "2026-01-15", to: "2026-01-25" },
		]);
		expect(runs).toEqual([
			{ from: "2026-01-10", to: "2026-01-14", files: 2 },
			{ from: "2026-01-15", to: "2026-01-20", files: 3 },
			{ from: "2026-01-21", to: "2026-01-25", files: 2 },
		]);
	});

	it("finds no overlap between files that only touch", () => {
		expect(
			overlapRuns([
				{ from: "2026-01-01", to: "2026-01-31" },
				{ from: "2026-02-01", to: "2026-02-28" },
			]),
		).toEqual([]);
	});

	it("joins months each covered twice into one run", () => {
		expect(
			overlapRuns([
				{ from: "2026-01-01", to: "2026-12-31" },
				{ from: "2026-01-01", to: "2026-01-31" },
				{ from: "2026-02-01", to: "2026-02-28" },
			]),
		).toEqual([{ from: "2026-01-01", to: "2026-02-28", files: 2 }]);
	});
});
