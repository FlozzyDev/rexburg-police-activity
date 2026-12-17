import { describe, expect, it } from "vitest";
import type { ReportRow } from "../../../src/api/types";
import { groupCounts, monthCalendar, reportsOf } from "./month-page";

const report = (date: string, group: string): ReportRow => ({
	id: `${date}-${group}`,
	date,
	classification: "",
	group,
	synopsis: "",
});

const REPORTS = [
	report("2026-11-30", "traffic"),
	report("2026-12-01", "traffic"),
	report("2026-12-01", "service"),
	report("2026-12-01", "other"),
	report("2026-12-15", "people"),
	report("2026-12-16", "people"),
];

describe("reportsOf", () => {
	it("keeps the month's reports, or only its first days", () => {
		expect(reportsOf(REPORTS, "2026-12").map((r) => r.date)).toEqual([
			"2026-12-01",
			"2026-12-01",
			"2026-12-01",
			"2026-12-15",
			"2026-12-16",
		]);
		expect(reportsOf(REPORTS, "2026-12", 15)).toHaveLength(4);
		expect(reportsOf(REPORTS, "2026-10")).toEqual([]);
	});
});

it("counts reports by group in the fixed order", () => {
	expect(groupCounts(REPORTS)).toEqual([
		{ group: "service", count: 1 },
		{ group: "traffic", count: 2 },
		{ group: "people", count: 2 },
		{ group: "other", count: 1 },
	]);
});

describe("monthCalendar", () => {
	it("puts the 1st on its weekday and every day after it, its reports in group order", () => {
		// 1 December 2026 is a Tuesday.
		const { offset, days } = monthCalendar("2026-12", "2026-12-15", reportsOf(REPORTS, "2026-12"));
		expect(offset).toBe(2);
		expect(days).toHaveLength(31);
		expect(days[0]).toEqual({
			date: "2026-12-01",
			day: 1,
			groups: ["service", "traffic", "other"],
			published: true,
		});
		expect(days[1]?.groups).toEqual([]);
		expect(days.filter((d) => d.published).map((d) => d.day)).toEqual(
			Array.from({ length: 15 }, (_, i) => i + 1),
		);
	});

	it("starts a month whose 1st is a Sunday with no empty cells", () => {
		// 1 November 2026 is a Sunday; February 2024 has 29 days.
		expect(monthCalendar("2026-11", "2026-11-30", []).offset).toBe(0);
		expect(monthCalendar("2024-02", "2024-02-29", []).days).toHaveLength(29);
	});
});
