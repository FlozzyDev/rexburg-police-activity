import { describe, expect, it } from "vitest";
import type { ReportRow } from "../../../src/api/types";
import { NO_FILTERS } from "./filters-url";
import {
	countByMonth,
	filterReports,
	isSearchable,
	pageOf,
	prepare,
	topClassifications,
	words,
} from "./query";

let next = 0;
function report(date: string, classification: string, group: string, synopsis: string): ReportRow {
	next++;
	return { id: `id${String(next).padStart(5, "0")}`, date, classification, group, synopsis };
}

// In date order, then id, as /api/data/:year sends them.
const REPORTS = [
	report("2024-06-02", "THEFT", "property", "A bicycle was reported stolen."),
	report("2026-01-03", "THEFT", "property", "A bicycle was reported stolen from a rack."),
	report("2026-01-09", "FOUND PROPERTY", "property", "Officers took a report of a found bicycle."),
	report("2026-01-09", "TRAFFIC ACCIDENT", "traffic", "A bicycle and a car collided."),
	report("2026-02-14", "THEFT", "property", "A bicyclist reported a stolen wallet."),
	report("2026-02-20", "BICYCLE THEFT", "property", "A report was taken."),
	report("2026-03-01", "", "other", ""),
	report("2026-03-05", "WELFARE CHECK", "welfare", "Café owner asked for a welfare check."),
	report("2026-03-07", "THEFT", "property", "Shoplifting at a store; the suspect left on a bike."),
];
const PREPARED = prepare(REPORTS);
const ids = (rows: ReportRow[]) => rows.map((r) => r.id);
const run = (filters: Partial<typeof NO_FILTERS> & { from?: string; to?: string; q?: string }) =>
	filterReports(PREPARED, { ...NO_FILTERS, ...filters });

describe("words", () => {
	it("splits on anything that is not a letter or a number, without case or accents", () => {
		expect(words("Stolen  BICYCLE-rack, café 24/7")).toEqual([
			"stolen",
			"bicycle",
			"rack",
			"cafe",
			"24",
			"7",
		]);
	});

	it("finds no words in punctuation or emoji", () => {
		for (const q of ["", "-", "***", '"', "🚲"]) expect(isSearchable(q)).toBe(false);
		expect(isSearchable("bike!")).toBe(true);
	});
});

describe("filterReports", () => {
	it("matches the order 015 search: words, a group and a start date", () => {
		expect(ids(run({ q: "bicycle", groups: ["property"], from: "2026-01-01" }))).toEqual([
			"id00002",
			"id00003",
			"id00006",
		]);
	});

	it("takes the last word as the start of a word and the others whole", () => {
		expect(ids(run({ q: "bicy" }))).toHaveLength(6);
		expect(ids(run({ q: "bicy reported" }))).toEqual([]);
		expect(ids(run({ q: "reported bicy" }))).toEqual(["id00001", "id00002", "id00005"]);
		expect(ids(run({ q: "stole" }))).toEqual(["id00001", "id00002", "id00005"]);
		expect(ids(run({ q: "stole wallet" }))).toEqual([]);
	});

	it("needs every word, in any order, in the synopsis or the classification", () => {
		expect(ids(run({ q: "theft taken" }))).toEqual(["id00006"]);
		expect(ids(run({ q: "CAFE welfare" }))).toEqual(["id00008"]);
		expect(ids(run({ q: "café" }))).toEqual(["id00008"]);
	});

	it("does not match inside a word", () => {
		expect(ids(run({ q: "icycle" }))).toEqual([]);
		expect(ids(run({ q: "bike" }))).toEqual(["id00009"]);
	});

	it("filters by dates inclusive, groups and classifications", () => {
		expect(ids(run({ from: "2026-01-09", to: "2026-02-14" }))).toEqual([
			"id00003",
			"id00004",
			"id00005",
		]);
		expect(ids(run({ groups: ["traffic", "other"] }))).toEqual(["id00004", "id00007"]);
		expect(ids(run({ classifications: ["THEFT"], to: "2026-02-28" }))).toEqual([
			"id00001",
			"id00002",
			"id00005",
		]);
	});

	it("needs every kind of filter, and any one value within a kind", () => {
		expect(run({ groups: ["traffic"], classifications: ["THEFT"] })).toEqual([]);
		expect(ids(run({ classifications: ["BICYCLE THEFT", "WELFARE CHECK"] }))).toEqual([
			"id00006",
			"id00008",
		]);
		expect(
			ids(run({ groups: ["property"], classifications: ["THEFT", "TRAFFIC ACCIDENT"] })),
		).toEqual(["id00001", "id00002", "id00005", "id00009"]);
	});

	it("finds nothing for words that hold no letter or number", () => {
		expect(run({ q: "!!!" })).toEqual([]);
		expect(run({})).toHaveLength(REPORTS.length);
	});
});

describe("pageOf", () => {
	const rows = Array.from({ length: 60 }, (_, i) =>
		report("2026-10-26", "THEFT", "property", `Row ${i}`),
	);

	it("pages newest first from the end and oldest first from the start", () => {
		const newest = pageOf(rows, "newest", 1);
		expect(newest.total).toBe(60);
		expect(newest.records.map((r) => r.synopsis).slice(0, 2)).toEqual(["Row 59", "Row 58"]);
		expect(pageOf(rows, "newest", 3).records.map((r) => r.synopsis)).toEqual(
			Array.from({ length: 10 }, (_, i) => `Row ${9 - i}`),
		);
		expect(pageOf(rows, "oldest", 2).records[0]?.synopsis).toBe("Row 25");
		expect(pageOf(rows, "oldest", 3).records).toHaveLength(10);
	});

	it("is empty past the last page and keeps the page asked for", () => {
		expect(pageOf(rows, "newest", 4)).toEqual({ total: 60, page: 4, pageSize: 25, records: [] });
		expect(pageOf(rows, "oldest", 4).records).toEqual([]);
	});
});

describe("counts", () => {
	it("counts each month that has a match", () => {
		expect(countByMonth(run({ q: "bicycle" }))).toEqual([
			{ month: "2024-06", count: 1 },
			{ month: "2026-01", count: 3 },
			{ month: "2026-02", count: 1 },
		]);
	});

	it("puts the most frequent classification first, ties by name, empty ones kept", () => {
		expect(topClassifications(REPORTS, 3)).toEqual([
			{ classification: "THEFT", group: "property", count: 4 },
			{ classification: "", group: "other", count: 1 },
			{ classification: "BICYCLE THEFT", group: "property", count: 1 },
		]);
	});
});

describe("speed", () => {
	it("filters 20,000 reports in under 30 ms", () => {
		const big = prepare(
			Array.from({ length: 20_000 }, (_, i) => {
				const base = REPORTS[i % REPORTS.length] as ReportRow;
				return { ...base, id: `big${i}`, synopsis: `${base.synopsis} Case ${i} was closed later.` };
			}),
		);
		const filters = { ...NO_FILTERS, groups: ["property"], q: "reported stolen bic" };
		filterReports(big, filters);
		const start = performance.now();
		const found = filterReports(big, filters);
		const took = performance.now() - start;
		expect(found.length).toBeGreaterThan(4000);
		expect(took).toBeLessThan(30);
	});
});
