import type { MetaResponse, MonthResponse, OverviewResponse } from "../../../src/api/types";

// The published figures as of 16 December 2026, for the Overview's tests.
const months = (year: string, counts: (number | null)[]) =>
	counts.map((count, i) => ({ month: `${year}-${String(i + 1).padStart(2, "0")}`, count }));

export const OVERVIEW: OverviewResponse = {
	latestMonth: { month: "2026-11", count: 327 },
	sameMonthLastYear: null,
	currentMonth: { month: "2026-12", count: 216, partial: true, through: "2026-12-15" },
	latestYear: { year: "2026", count: 4041, partial: true, through: "2026-12-15" },
	previousYear: null,
	recent: {
		from: "2026-01",
		to: "2026-12",
		byGroup: [
			{ group: "service", count: 1317 },
			{ group: "traffic", count: 985 },
			{ group: "property", count: 614 },
			{ group: "disturbances", count: 563 },
			{ group: "welfare", count: 193 },
			{ group: "people", count: 169 },
			{ group: "other", count: 200 },
		],
	},
	byMonth: [
		...months("2024", [548, 612, 484, 418, 395, 316, 419, 342, 380, 410, 334, 368]),
		...months("2025", Array(12).fill(null)),
		...months("2026", [352, 313, 358, 325, 375, 346, 366, 308, 371, 384, 327, 216]),
	],
	byWeekday: [744, 1501, 1513, 1441, 1506, 1405, 957].map((count, weekday) => ({ weekday, count })),
};

const MONTH_BASE = {
	byGroup: [],
	topClassifications: [],
	byWeekday: [],
	byDay: [],
	sameMonthLastYear: null,
};

export const NOVEMBER: MonthResponse = {
	...MONTH_BASE,
	month: "2026-11",
	total: 327,
	partial: false,
	through: "2026-11-30",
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

export const DECEMBER: MonthResponse = {
	...MONTH_BASE,
	month: "2026-12",
	total: 216,
	partial: true,
	through: "2026-12-15",
	busiestDay: { date: "2026-12-02", count: 21 },
	previousMonth: {
		month: "2026-11",
		throughDay: 15,
		total: 228,
		change: -12,
		rises: [],
		falls: [],
	},
};

export const META: MetaResponse = {
	firstDate: "2024-01-03",
	lastDate: "2026-12-15",
	total: 9067,
	groups: [
		{ id: "service", name: "Service and assistance", description: "", count: 3312 },
		{ id: "traffic", name: "Traffic", description: "", count: 2192 },
		{ id: "property", name: "Property", description: "", count: 1400 },
		{ id: "disturbances", name: "Disturbances and disputes", description: "", count: 1200 },
		{ id: "welfare", name: "Welfare and health", description: "", count: 420 },
		{ id: "people", name: "Offenses against people", description: "", count: 343 },
		{ id: "other", name: "Other", description: "", count: 200 },
	],
	classifications: [
		{ classification: "SECURITY CHECK", group: "service", count: 500 },
		{ classification: "PUBLIC SERVICE", group: "service", count: 900 },
		{ classification: "AGENCY ASSIST", group: "service", count: 400 },
		{ classification: "CIVIL", group: "service", count: 100 },
		{ classification: "TRAFFIC ACCIDENT", group: "traffic", count: 1697 },
	],
	months: [
		...months("2024", [548, 612, 484, 418, 395, 316, 419, 342, 380, 410, 334, 368]),
		...months("2026", [352, 313, 358, 325, 375, 346, 366, 308, 371, 384, 327, 216]),
	].map((m) => ({ month: m.month, count: m.count ?? 0 })),
	setAside: 35,
	lastChecked: null,
	lastUpdated: null,
};
