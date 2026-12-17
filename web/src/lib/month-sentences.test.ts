import { describe, expect, it } from "vitest";
import type { MonthResponse } from "../../../src/api/types";
import {
	busiestDaySentence,
	changesNote,
	difference,
	groupChanges,
	monthLead,
	periodHeading,
	periodLabel,
} from "./month-sentences";

function month(over: Partial<MonthResponse>): MonthResponse {
	return {
		month: "2026-11",
		total: 327,
		partial: false,
		through: "2026-11-30",
		byGroup: [],
		topClassifications: [],
		byWeekday: [],
		byDay: [],
		busiestDay: { date: "2026-11-19", count: 22 },
		previousMonth: null,
		sameMonthLastYear: null,
		...over,
	};
}

const october = {
	month: "2026-10",
	throughDay: null,
	total: 384,
	change: -57,
	rises: [],
	falls: [],
};

describe("monthLead", () => {
	it("gives the total and both comparisons for a whole month", () => {
		const lead = monthLead(
			month({
				previousMonth: october,
				sameMonthLastYear: { month: "2025-11", throughDay: null, total: 300, change: 27 },
			}),
		);
		expect(lead).toEqual([
			"The department recorded 327 reports in November 2026.",
			"That is 57 fewer than October, which had 384: a fall of 15%.",
			"It is 27 more than November 2025, which had 300: a rise of 9%.",
		]);
	});

	it("says there is nothing to compare with when the API gives neither comparison", () => {
		expect(monthLead(month({ month: "2024-01", total: 548, through: "2024-01-31" }))).toEqual([
			"The department recorded 548 reports in January 2024.",
			"There are no reports for the month before or for the same month a year earlier, so there is nothing to compare it with.",
		]);
	});

	it("names the one missing comparison", () => {
		expect(monthLead(month({ previousMonth: october }))[2]).toBe(
			"There are no reports for November 2025 to compare with.",
		);
		const onlyYear = monthLead(
			month({
				month: "2026-01",
				sameMonthLastYear: { month: "2025-01", throughDay: null, total: 340, change: 12 },
			}),
		);
		expect(onlyYear.slice(1)).toEqual([
			"That is 12 more than January 2025, which had 340: a rise of 4%.",
			"There are no reports for December 2025 to compare with.",
		]);
	});

	it("says a partial month runs through its last day and compares the same days only", () => {
		const lead = monthLead(
			month({
				month: "2026-12",
				total: 216,
				partial: true,
				through: "2026-12-15",
				previousMonth: { ...october, month: "2026-11", throughDay: 15, total: 156, change: 60 },
			}),
		);
		expect(lead[0]).toBe("There are 216 reports for December 2026 so far, through 15 December.");
		expect(lead[1]).toBe(
			"That is 60 more than the first 15 days of November, which had 156: a rise of 38%.",
		);
	});
});

describe("difference", () => {
	const base = { month: "2026-10", throughDay: null };

	it("states a rise and a fall in plain words", () => {
		expect(difference({ ...base, total: 100, change: 12 }, "2026-11")).toBe(
			"12 more than October, which had 100: a rise of 12%",
		);
		expect(difference({ ...base, total: 100, change: -1 }, "2026-11")).toBe(
			"1 fewer than October, which had 100: a fall of 1%",
		);
	});

	it("says when nothing changed", () => {
		expect(difference({ ...base, total: 384, change: 0 }, "2026-11")).toBe(
			"the same as October, which also had 384",
		);
	});

	it("gives no percentage when the base is under 30", () => {
		expect(difference({ ...base, total: 29, change: 10 }, "2026-11")).toBe(
			"10 more than October, which had 29",
		);
		expect(difference({ ...base, total: 30, change: 3 }, "2026-11")).toBe(
			"3 more than October, which had 30: a rise of 10%",
		);
	});

	it("names the year when the other month is in another year, and one day as a date", () => {
		expect(difference({ month: "2025-12", throughDay: 1, total: 12, change: 2 }, "2026-01")).toBe(
			"2 more than 1 December 2025, which had 12",
		);
	});
});

describe("periodLabel and periodHeading", () => {
	it("name the first days of a month a partial month is set against", () => {
		expect(periodLabel("2026-11", "2026-12", 15)).toBe("the first 15 days of November");
		expect(periodHeading("2026-11", "2026-12", 15)).toBe("1 to 15 November");
		expect(periodHeading("2026-11", "2026-12", 1)).toBe("1 November");
		expect(periodHeading("2026-11", "2026-12", null)).toBe("November");
	});

	it("say the plain month when the days counted reach its end", () => {
		expect(periodLabel("2026-02", "2026-03", 30)).toBe("February");
		expect(periodHeading("2026-02", "2026-03", 30)).toBe("February");
		expect(periodLabel("2028-02", "2028-03", 29)).toBe("February");
		expect(periodLabel("2028-02", "2028-03", 28)).toBe("the first 28 days of February");
		expect(periodLabel("2028-01", "2028-02", 29)).toBe("the first 29 days of January");
	});

	it("leave out the same-days words when the whole month was counted", () => {
		const march = month({
			month: "2026-03",
			partial: true,
			through: "2026-03-30",
			previousMonth: {
				month: "2026-02",
				throughDay: 30,
				total: 313,
				change: 40,
				rises: [],
				falls: [],
			},
		});
		expect(changesNote(march)).toBe("The largest differences from February, by classification.");
		expect(monthLead(march)[1]).toBe(
			"That is 40 more than February, which had 313: a rise of 13%.",
		);
	});
});

describe("changesNote", () => {
	it("says why there is no table when there is no month before", () => {
		expect(changesNote(month({ month: "2024-01" }))).toBe(
			"There are no reports for December 2023, so there is nothing to set this month against.",
		);
	});

	it("says a partial month is compared over the same days", () => {
		const note = changesNote(
			month({ month: "2026-12", previousMonth: { ...october, month: "2026-11", throughDay: 15 } }),
		);
		expect(note).toContain("the first 15 days of November");
		expect(note).toContain("same days");
	});
});

describe("busiestDaySentence", () => {
	it("names the busiest day", () => {
		const byDay = [
			{ date: "2026-11-18", count: 9 },
			{ date: "2026-11-19", count: 22 },
		];
		expect(busiestDaySentence(byDay)).toBe("The busiest day was 19 November, with 22 reports.");
	});

	it("names every day that ties for the most", () => {
		const byDay = [
			{ date: "2026-11-01", count: 4 },
			{ date: "2026-11-02", count: 1 },
			{ date: "2026-11-03", count: 4 },
		];
		expect(busiestDaySentence(byDay)).toBe(
			"The most on any one day was 4 reports, on 1 November and 3 November.",
		);
	});
});

describe("groupChanges", () => {
	it("sets each group against the month before, in the fixed order, and keeps a group that went", () => {
		const m = month({
			previousMonth: october,
			byGroup: [
				{ group: "traffic", count: 92 },
				{ group: "service", count: 98 },
				{ group: "people", count: 4 },
			],
		});
		const before = [
			{ group: "service", count: 98 },
			{ group: "traffic", count: 103 },
			{ group: "welfare", count: 6 },
			{ group: "people", count: 9 },
		];
		expect(groupChanges(m, before)).toEqual([
			{ group: "service", count: 98, change: "the same as October, which also had 98" },
			{
				group: "traffic",
				count: 92,
				change: "11 fewer than October, which had 103: a fall of 11%",
			},
			{ group: "welfare", count: 0, change: "6 fewer than October, which had 6" },
			{ group: "people", count: 4, change: "5 fewer than October, which had 9" },
		]);
	});

	it("names the days a partial month is set against, and says nothing without a month before", () => {
		const partial = month({
			month: "2026-12",
			partial: true,
			through: "2026-12-15",
			previousMonth: { ...october, month: "2026-11", throughDay: 15 },
			byGroup: [{ group: "traffic", count: 40 }],
		});
		expect(groupChanges(partial, [{ group: "traffic", count: 32 }])).toEqual([
			{
				group: "traffic",
				count: 40,
				change: "8 more than the first 15 days of November, which had 32: a rise of 25%",
			},
		]);
		expect(groupChanges(month({ byGroup: [{ group: "traffic", count: 40 }] }), null)).toEqual([
			{ group: "traffic", count: 40, change: null },
		]);
	});
});
