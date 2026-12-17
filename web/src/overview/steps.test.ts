import { describe, expect, it } from "vitest";
import type { OverviewResponse } from "../../../src/api/types";
import { DECEMBER, META, NOVEMBER, OVERVIEW } from "./fixtures";
import {
	groupsStep,
	introSteps,
	monthsStep,
	partialMonths,
	reportsStep,
	soFarStep,
	soFarStrip,
	unpublishedStep,
	weekStep,
	yearTotals,
} from "./steps";

const GROUPS = META.groups.map((g) => ({ group: g.id, count: g.count }));
const week = (counts: number[]): OverviewResponse => ({
	...OVERVIEW,
	byWeekday: counts.map((count, weekday) => ({ weekday, count })),
});

describe("the introduction's steps", () => {
	it("runs through six steps with their layouts when a month is under way", () => {
		const steps = introSteps(OVERVIEW, GROUPS, DECEMBER);
		expect(steps.map((s) => [s.id, s.layout])).toEqual([
			["reports", "wall"],
			["unpublished", "wall"],
			["groups", "groups"],
			["week", "weekdays"],
			["months", "months"],
			["soFar", "months"],
		]);
	});

	it("totals each year and leaves an unpublished year as null, not zero", () => {
		expect(yearTotals(OVERVIEW)).toEqual([
			{ year: "2024", count: 5026 },
			{ year: "2025", count: null },
			{ year: "2026", count: 4041 },
		]);
	});

	it("gives the totals of the years with reports, the partial year through its last day", () => {
		expect(reportsStep(OVERVIEW).text).toBe(
			"Every mark is one report. The department has published 9,067 reports: 5,026 in 2024 and 4,041 in 2026 through 15 December.",
		);
		const one: OverviewResponse = {
			...OVERVIEW,
			latestYear: { ...OVERVIEW.latestYear, partial: false },
			byMonth: [{ month: "2026-01", count: 1 }],
		};
		expect(reportsStep(one).text).toBe(
			"Every mark is one report. The department has published 1 report, all in 2026.",
		);
		const partialOnly: OverviewResponse = {
			...OVERVIEW,
			byMonth: [{ month: "2026-12", count: 216 }],
		};
		expect(reportsStep(partialOnly).text).toBe(
			"Every mark is one report. The department has published 216 reports, all in 2026 through 15 December.",
		);
	});

	it("names the unpublished year, dims every mark, and is left out when no year is missing", () => {
		const step = unpublishedStep(OVERVIEW);
		expect(step?.text).toBe(
			"The reports for 2025 were not published. That is not the same as a year with no activity: the hatched band marks the gap.",
		);
		expect(step?.highlight).toEqual([]);
		expect(
			unpublishedStep({ ...OVERVIEW, byMonth: OVERVIEW.byMonth.filter((m) => m.count !== null) }),
		).toBeNull();
	});

	it("names the largest group with its share in words, and ties", () => {
		expect(groupsStep(GROUPS).text).toBe(
			"Gathered into the seven groups, the largest is Service and assistance: 3,312 reports, just over a third of them all.",
		);
		const tied = [
			{ group: "service", count: 50 },
			{ group: "traffic", count: 50 },
		];
		expect(groupsStep(tied).text).toBe(
			"Gathered into the seven groups, the largest are Service and assistance and Traffic, with 50 reports each, about half of them all.",
		);
		expect(groupsStep(null).text).toMatch(/^The marks gather into the seven groups/);
	});

	it("names the busiest and quietest weekday, with ties as the weekday sentence has them", () => {
		expect(weekStep(OVERVIEW).text).toBe(
			"By day of the week: Tuesday has the most reports, 1,513, and Sunday the fewest, 744.",
		);
		expect(weekStep(week([5, 9, 9, 7, 7, 7, 5])).text).toBe(
			"By day of the week: Monday and Tuesday have the most reports, 9 each, and Sunday and Saturday the fewest, 5 each.",
		);
		expect(weekStep(week([4, 4, 4, 4, 4, 4, 4])).text).toBe(
			"By day of the week, every day has 4 reports.",
		);
		expect(weekStep(week([3, 9, 9, 9, 3, 6, 6])).text).toBe(
			"By day of the week, several days share the most or the fewest, between 3 and 9 reports each.",
		);
	});

	it("names the busiest month and the quietest whole month, leaving out the partial one", () => {
		const step = monthsStep(OVERVIEW);
		expect(step.text).toBe(
			"Stacked by month, the most was 612, in February 2024; the fewest in a whole month was 308, in August 2026.",
		);
		expect(step.highlight).toEqual([{ from: "2024-02-01", to: "2024-02-31" }]);
	});

	it("names every month tied for the most", () => {
		const o: OverviewResponse = {
			...OVERVIEW,
			currentMonth: null,
			byMonth: [
				{ month: "2026-01", count: 5 },
				{ month: "2026-02", count: 10 },
				{ month: "2026-03", count: 7 },
				{ month: "2026-04", count: 10 },
				{ month: "2026-05", count: 8 },
			],
		};
		const step = monthsStep(o);
		expect(step.text).toBe(
			"Stacked by month, the most was 10, in each of February 2026 and April 2026; the fewest in a whole month was 7, in March 2026.",
		);
		expect(step.highlight).toEqual([
			{ from: "2026-02-01", to: "2026-02-31" },
			{ from: "2026-04-01", to: "2026-04-31" },
		]);
	});

	it("never calls the first month, a month beside the gap or the month under way the fewest whole month", () => {
		expect([...partialMonths(OVERVIEW)].sort()).toEqual([
			"2024-01",
			"2024-12",
			"2026-01",
			"2026-12",
		]);
		const o: OverviewResponse = {
			...OVERVIEW,
			byMonth: [
				{ month: "2024-01", count: 1 },
				{ month: "2024-02", count: 50 },
				{ month: "2024-03", count: 40 },
				{ month: "2024-04", count: 2 },
				{ month: "2024-05", count: null },
				{ month: "2024-06", count: 3 },
				{ month: "2024-07", count: 45 },
				{ month: "2024-08", count: 4 },
			],
			currentMonth: { month: "2024-08", count: 4, partial: true, through: "2024-08-02" },
		};
		expect(monthsStep(o).text).toBe(
			"Stacked by month, the most was 50, in February 2024; the fewest in a whole month was 40, in March 2024.",
		);
		const none: OverviewResponse = { ...o, byMonth: o.byMonth.slice(0, 1), currentMonth: null };
		expect(monthsStep(none).text).toBe("Stacked by month, the most was 1, in January 2024.");
	});

	it("compares this month with the same days of the month before and lights both", () => {
		const step = soFarStep(OVERVIEW, DECEMBER);
		expect(step?.text).toBe(
			"There are 216 reports from 1 to 15 December 2026, 12 fewer than the first 15 days of November, which had 228: a fall of 5%.",
		);
		expect(step?.highlight).toEqual([
			{ from: "2026-12-01", to: "2026-12-15" },
			{ from: "2026-11-01", to: "2026-11-15" },
		]);
	});

	it("gives the count alone before the month's comparison arrives, or for the wrong month", () => {
		const alone = "There are 216 reports from 1 to 15 December 2026.";
		expect(soFarStep(OVERVIEW, null)?.text).toBe(alone);
		expect(soFarStep(OVERVIEW, NOVEMBER)?.text).toBe(alone);
	});

	it("has five steps when no month is under way", () => {
		const o = { ...OVERVIEW, currentMonth: null };
		expect(soFarStep(o, null)).toBeNull();
		expect(introSteps(o, GROUPS, null)).toHaveLength(5);
	});
});

describe("the strip under the header", () => {
	it("gives the count, the dates and the comparison", () => {
		expect(soFarStrip(OVERVIEW, DECEMBER)).toEqual([
			"This month so far",
			"216 reports",
			"1 to 15 December 2026",
			"12 fewer than the first 15 days of November, which had 228: a fall of 5%",
		]);
		expect(soFarStrip(OVERVIEW, null)).toHaveLength(3);
		expect(soFarStrip({ ...OVERVIEW, currentMonth: null }, DECEMBER)).toEqual([]);
	});
});
