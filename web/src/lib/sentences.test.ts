import { describe, expect, it } from "vitest";
import type { MonthResponse, OverviewResponse } from "../../../src/api/types";
import {
	monthSpan,
	overviewLead,
	reviewSentence,
	shareWords,
	soFarSentence,
	weekdaySentence,
} from "./sentences";

describe("shareWords", () => {
	it.each([
		[1 / 3, "about a third"],
		[0.346, "about a third"],
		[0.36, "just over a third"],
		[0.3, "nearly a third"],
		[0.5, "about half"],
		[0.47, "nearly half"],
		[0.53, "just over half"],
		[0.25, "about a quarter"],
		[0.75, "about three quarters"],
	])("%f reads %s", (share, words) => {
		expect(shareWords(share)).toBe(words);
	});

	it("writes a share far from every fraction as a percentage", () => {
		expect(shareWords(0.6)).toBe("60%");
		expect(shareWords(0.42)).toBe("42%");
		expect(shareWords(0.9)).toBe("90%");
		expect(shareWords(0.04)).toBe("4%");
	});

	it("gives a share below a quarter as a percentage", () => {
		expect(shareWords(0.07)).toBe("7%");
		expect(shareWords(0.13)).toBe("13%");
		expect(shareWords(0.165)).toBe("17%");
		expect(shareWords(0.22)).toBe("22%");
		expect(shareWords(0.24)).toBe("about a quarter");
	});

	it("goes to a percentage just past the edge of 'nearly'", () => {
		expect(shareWords(0.5 - 0.034)).toBe("nearly half");
		expect(shareWords(0.5 - 0.04)).toBe("46%");
	});
});

describe("monthSpan", () => {
	it("names the year once when both months are in it", () => {
		expect(monthSpan("2026-01", "2026-12")).toBe("January to December 2026");
	});
	it("names both years across a year end", () => {
		expect(monthSpan("2024-08", "2026-05")).toBe("August 2024 to May 2026");
	});
	it("names one month alone", () => {
		expect(monthSpan("2026-03", "2026-03")).toBe("March 2026");
	});
});

const OVERVIEW: OverviewResponse = {
	latestMonth: { month: "2026-11", count: 327 },
	sameMonthLastYear: null,
	currentMonth: { month: "2026-12", count: 216, partial: true, through: "2026-12-15" },
	latestYear: { year: "2026", count: 4006, partial: true, through: "2026-12-15" },
	previousYear: null,
	recent: {
		from: "2026-01",
		to: "2026-12",
		byGroup: [
			{ group: "service", count: 986 },
			{ group: "traffic", count: 985 },
			{ group: "property", count: 438 },
			{ group: "disturbances", count: 586 },
			{ group: "welfare", count: 545 },
			{ group: "people", count: 169 },
			{ group: "other", count: 332 },
		],
	},
	byMonth: [],
	byWeekday: [],
};

describe("overviewLead", () => {
	it("states the latest whole month and the service share of the twelve months", () => {
		expect(overviewLead(OVERVIEW)).toBe(
			"In November 2026 the Rexburg Police Department recorded 327 reports. Across the latest twelve months of reports, January to December 2026, about a quarter were service and assistance: front-desk services such as fingerprinting, lost and found, and help for other agencies.",
		);
	});

	it("falls back to the partial month when there is no whole one", () => {
		const lead = overviewLead({ ...OVERVIEW, latestMonth: null });
		expect(
			lead.startsWith(
				"From 1 to 15 December 2026 the Rexburg Police Department recorded 216 reports.",
			),
		).toBe(true);
	});

	it("says nothing about a share when there is no service work", () => {
		const lead = overviewLead({
			...OVERVIEW,
			recent: { ...OVERVIEW.recent, byGroup: [{ group: "traffic", count: 1 }] },
		});
		expect(lead).toBe("In November 2026 the Rexburg Police Department recorded 327 reports.");
	});
});

const DECEMBER: MonthResponse = {
	month: "2026-12",
	total: 216,
	partial: true,
	through: "2026-12-15",
	byGroup: [],
	topClassifications: [],
	byWeekday: [],
	byDay: [],
	busiestDay: { date: "2026-12-02", count: 21 },
	previousMonth: {
		month: "2026-11",
		throughDay: 15,
		total: 228,
		change: -12,
		rises: [],
		falls: [],
	},
	sameMonthLastYear: null,
};

describe("soFarSentence", () => {
	it("compares with the same days of the month before", () => {
		expect(soFarSentence(DECEMBER)).toBe(
			"There are 216 reports from 1 to 15 December 2026, 12 fewer than the first 15 days of November, which had 228: a fall of 5%.",
		);
	});

	it("leaves the comparison out when there is no month before", () => {
		expect(soFarSentence({ ...DECEMBER, previousMonth: null })).toBe(
			"There are 216 reports from 1 to 15 December 2026.",
		);
	});

	it("never compares a partial month with a whole one", () => {
		const whole = { ...DECEMBER.previousMonth, throughDay: null } as MonthResponse["previousMonth"];
		expect(soFarSentence({ ...DECEMBER, previousMonth: whole })).toBe(
			"There are 216 reports from 1 to 15 December 2026.",
		);
	});
});

describe("reviewSentence", () => {
	const november: MonthResponse = {
		...DECEMBER,
		month: "2026-11",
		total: 327,
		partial: false,
		through: "2026-11-30",
		byDay: [
			{ date: "2026-11-18", count: 9 },
			{ date: "2026-11-19", count: 22 },
		],
		busiestDay: { date: "2026-11-19", count: 22 },
		previousMonth: {
			month: "2026-10",
			throughDay: null,
			total: 384,
			change: -57,
			rises: [],
			falls: [],
		},
	};

	it("gives the total, the change and the busiest day", () => {
		expect(reviewSentence(november)).toBe(
			"There are 327 reports for November 2026, 57 fewer than October, which had 384: a fall of 15%. The busiest day was 19 November, with 22 reports.",
		);
	});

	it("names every busiest day on a tie", () => {
		const tie = { ...november, byDay: [...november.byDay, { date: "2026-11-20", count: 22 }] };
		expect(reviewSentence(tie)).toBe(
			"There are 327 reports for November 2026, 57 fewer than October, which had 384: a fall of 15%. The most on any one day was 22 reports, on 19 November and 20 November.",
		);
	});

	it("leaves out the change when there is no month before", () => {
		expect(reviewSentence({ ...november, previousMonth: null })).toBe(
			"There are 327 reports for November 2026. The busiest day was 19 November, with 22 reports.",
		);
	});
});

describe("weekdaySentence", () => {
	it("names the days with the most and fewest reports", () => {
		const byWeekday = [744, 1501, 1513, 1441, 1506, 1405, 957].map((count, weekday) => ({
			weekday,
			count,
		}));
		expect(weekdaySentence(byWeekday)).toBe(
			"Tuesday has the most reports, 1,513, and Sunday the fewest, 744.",
		);
	});

	it("names both days when two tie", () => {
		const byWeekday = [700, 1500, 1500, 1400, 1300, 1200, 700].map((count, weekday) => ({
			weekday,
			count,
		}));
		expect(weekdaySentence(byWeekday)).toBe(
			"Monday and Tuesday have the most reports, 1,500 each, and Sunday and Saturday the fewest, 700 each.",
		);
	});

	it("says nothing when more than two days tie", () => {
		const byWeekday = [700, 1500, 1500, 1500, 1300, 1200, 800].map((count, weekday) => ({
			weekday,
			count,
		}));
		expect(weekdaySentence(byWeekday)).toBeNull();
	});

	it("says nothing when every day is the same", () => {
		expect(weekdaySentence([])).toBeNull();
	});
});
