import { describe, expect, it } from "vitest";
import type { ReportRow } from "../../../src/api/types";
import {
	type Change,
	changedMost,
	changeWords,
	compareOptions,
	covered,
	differenceSentence,
	groupPairs,
	mergeByDate,
	periodName,
	periodPhrase,
	startingOption,
	unavailable,
	weekdayPairs,
} from "./compare";

const RANGE = { first: "2024-01-01", last: "2026-12-15" };
const PUBLISHED = ["2024", "2026"];

let n = 0;
function row(over: Partial<ReportRow>): ReportRow {
	n++;
	return {
		id: `r${String(n).padStart(4, "0")}`,
		date: "2026-11-02",
		classification: "TRAFFIC STOP",
		group: "traffic",
		synopsis: "",
		...over,
	};
}
const many = (k: number, over: Partial<ReportRow>) => Array.from({ length: k }, () => row(over));

describe("covered", () => {
	it("keeps a period the data covers whole", () => {
		expect(covered({ from: "2026-11-01", to: "2026-11-30" }, RANGE, PUBLISHED)).toEqual({
			from: "2026-11-01",
			to: "2026-11-30",
			days: 30,
			notes: [],
		});
	});

	it("trims days after the latest report and says so", () => {
		expect(covered({ from: "2026-01-01", to: "2026-12-31" }, RANGE, PUBLISHED)).toEqual({
			from: "2026-01-01",
			to: "2026-12-15",
			days: 349,
			notes: ["Counted to 15 December 2026, the latest report."],
		});
	});

	it("trims an end inside the unpublished year and leaves out a year inside the period", () => {
		const end = covered({ from: "2024-12-16", to: "2025-12-15" }, RANGE, PUBLISHED);
		expect(end).toMatchObject({ from: "2024-12-16", to: "2024-12-31", days: 16 });
		expect(end?.notes).toEqual([
			"Counted to 31 December 2024: no reports were published for 2025.",
		]);
		const across = covered({ from: "2024-07-01", to: "2026-06-30" }, RANGE, PUBLISHED);
		expect(across?.days).toBe(184 + 181);
		expect(across?.notes).toEqual(["2025 is left out: no reports were published for it."]);
	});

	it("is null for a period with no published day, and says why", () => {
		const p = { from: "2025-11-01", to: "2025-11-30" };
		expect(covered(p, RANGE, PUBLISHED)).toBe(null);
		expect(unavailable(p, RANGE, PUBLISHED)).toBe("No reports were published for 2025.");
		expect(unavailable({ from: "2023-11-01", to: "2023-11-30" }, RANGE, PUBLISHED)).toBe(
			"Before the first report, 1 January 2024.",
		);
	});
});

describe("compareOptions", () => {
	it("offers two years back when the year between was not published", () => {
		const options = compareOptions({ from: "2026-11-01", to: "2026-11-30" }, RANGE, PUBLISHED);
		expect(options.map((o) => [o.id, o.period, o.reason])).toEqual([
			["before", { from: "2026-10-02", to: "2026-10-31" }, null],
			["year", { from: "2025-11-01", to: "2025-11-30" }, "No reports were published for 2025."],
			["year2", { from: "2024-11-01", to: "2024-11-30" }, null],
		]);
		expect(startingOption(options, RANGE, PUBLISHED)?.id).toBe("year2");
	});

	it("leaves two years back out when a year earlier has reports", () => {
		const options = compareOptions({ from: "2024-11-01", to: "2024-11-30" }, RANGE, PUBLISHED);
		expect(options.map((o) => o.id)).toEqual(["before", "year"]);
		expect(options[1]?.reason).toBe("Before the first report, 1 January 2024.");
	});

	it("names whole years and months, and gives dates otherwise", () => {
		expect(periodName({ from: "2024-01-01", to: "2024-12-31" })).toBe("2024");
		expect(periodName({ from: "2026-11-01", to: "2026-11-30" })).toBe("November 2026");
		expect(periodName({ from: "2026-01-01", to: "2026-12-15" })).toBe(
			"1 January to 15 December 2026",
		);
	});
});

describe("differenceSentence", () => {
	const nov26 = { phrase: "in November 2026", days: 30 };
	const nov24 = { phrase: "in November 2024", days: 30 };

	it("gives the counts and a percentage of B when both are large enough", () => {
		expect(differenceSentence({ ...nov26, count: 120 }, { ...nov24, count: 100 })).toBe(
			"120 reports in November 2026 against 100 in November 2024: 20 more in November 2026, 20% more than in November 2024.",
		);
		expect(differenceSentence({ ...nov26, count: 80 }, { ...nov24, count: 100 })).toBe(
			"80 reports in November 2026 against 100 in November 2024: 20 fewer in November 2026, 20% fewer than in November 2024.",
		);
	});

	it("says less than 1% rather than a percentage that rounds to nothing", () => {
		expect(differenceSentence({ ...nov26, count: 1001 }, { ...nov24, count: 1000 })).toBe(
			"1,001 reports in November 2026 against 1,000 in November 2024: 1 more in November 2026, less than 1% more than in November 2024.",
		);
		expect(
			differenceSentence(
				{ phrase: "in A", count: 10010, days: 100 },
				{ phrase: "in B", count: 9900, days: 99 },
			),
		).toMatch(/^100\.1 a day in A against 100\.0 a day in B: less than 1% more a day in A\./);
	});

	it("gives counts alone when the smaller is under 20", () => {
		expect(differenceSentence({ ...nov26, count: 19 }, { ...nov24, count: 40 })).toBe(
			"19 reports in November 2026 against 40 in November 2024: 21 fewer in November 2026.",
		);
	});

	it("words ties and zero plainly", () => {
		expect(differenceSentence({ ...nov26, count: 12 }, { ...nov24, count: 12 })).toBe(
			"The same number in both periods: 12 reports each.",
		);
		expect(differenceSentence({ ...nov26, count: 0 }, { ...nov24, count: 0 })).toBe(
			"No reports in either period.",
		);
		expect(differenceSentence({ ...nov26, count: 0 }, { ...nov24, count: 7 })).toBe(
			"0 reports in November 2026 against 7 in November 2024: 7 fewer in November 2026.",
		);
	});

	it("compares periods of different lengths per day and says so", () => {
		const a = {
			phrase: periodPhrase({ from: "2026-01-01", to: "2026-12-15" }),
			count: 1082,
			days: 349,
		};
		const b = {
			phrase: periodPhrase({ from: "2024-01-01", to: "2024-12-31" }),
			count: 878,
			days: 366,
		};
		expect(differenceSentence(a, b)).toBe(
			"3.1 a day from 1 January to 15 December 2026 against 2.4 a day in 2024: 29% more a day from 1 January to 15 December 2026. 1,082 reports in 349 days against 878 in 366 days. The periods differ in length, so they are compared per day.",
		);
		expect(
			differenceSentence(
				{ phrase: "in A", count: 10, days: 10 },
				{ phrase: "in B", count: 22, days: 20 },
			),
		).toBe(
			"1.0 a day in A against 1.1 a day in B: fewer a day in A. 10 reports in 10 days against 22 in 20 days. The periods differ in length, so they are compared per day.",
		);
		expect(
			differenceSentence(
				{ phrase: "in A", count: 30, days: 10 },
				{ phrase: "in B", count: 60, days: 20 },
			),
		).toMatch(/^3\.0 a day in A against 3\.0 a day in B: about the same each day\./);
	});

	it("names a period inside a sentence with the word it needs", () => {
		expect(periodPhrase({ from: "2024-01-01", to: "2024-12-31" })).toBe("in 2024");
		expect(periodPhrase({ from: "2026-11-01", to: "2026-11-30" })).toBe("in November 2026");
		expect(periodPhrase({ from: "2026-01-01", to: "2026-01-10" })).toBe(
			"from 1 to 10 January 2026",
		);
		expect(periodPhrase({ from: "2026-01-05", to: "2026-01-05" })).toBe("on 5 January 2026");
	});
});

describe("breakdowns", () => {
	const a = [
		...many(9, { classification: "TRAFFIC STOP" }),
		...many(4, { classification: "THEFT", group: "property" }),
		...many(5, { classification: "ALARM", group: "service", date: "2026-11-01" }),
	];
	const b = [
		...many(2, { classification: "TRAFFIC STOP", date: "2024-11-03" }),
		...many(3, { classification: "THEFT", group: "property", date: "2024-11-03" }),
		...many(5, { classification: "ALARM", group: "service", date: "2024-11-03" }),
	];

	it("lists classifications that moved, with at least 5 reports on one side, largest first", () => {
		expect(changedMost(a, b, 30, 30, 10)).toEqual({
			changes: [{ classification: "TRAFFIC STOP", group: "traffic", a: 9, b: 2, change: 7 }],
			eligible: 2,
		});
		// Per 100 days: traffic stops 30 against 3, alarms 17 against 8.
		const { changes } = changedMost(a, b, 30, 60, 10);
		expect(changes.map((c) => [c.classification, c.change])).toEqual([
			["TRAFFIC STOP", 27],
			["ALARM", 9],
		]);
		expect(changeWords(changes[0] as Change, 30, 60)).toBe(
			"30 against 3 per 100 days (9 in 30 days, 2 in 60)",
		);
		expect(changeWords(changes[0] as Change, 30, 30)).toBe("9 against 2");
	});

	it("counts classifications that reach the floor even when none of them moved", () => {
		const same = many(6, { classification: "ALARM", group: "service" });
		expect(changedMost(same, same, 30, 30, 10)).toEqual({ changes: [], eligible: 1 });
		expect(changedMost(many(2, {}), [], 30, 30, 10)).toEqual({ changes: [], eligible: 0 });
	});

	it("counts groups in the fixed order and weekdays Sunday first", () => {
		const groups = groupPairs(a, b);
		expect(groups[0]).toEqual({ key: "service", label: "Service and assistance", a: 5, b: 5 });
		expect(groups.find((g) => g.key === "traffic")).toMatchObject({ a: 9, b: 2 });
		const days = weekdayPairs(a, b);
		// 1 November 2026 was a Sunday, 2 November a Monday, 3 November 2024 a Sunday.
		expect(days[0]).toEqual({ key: "Sunday", label: "Sunday", a: 5, b: 10 });
		expect(days[1]).toMatchObject({ a: 13, b: 0 });
	});

	it("merges two periods in date order, a shared report once", () => {
		const x = row({ date: "2026-01-02" });
		const y = row({ date: "2026-01-01" });
		const z = row({ date: "2026-01-03" });
		expect(mergeByDate([x, z], [y, x]).map((r) => r.id)).toEqual([y.id, x.id, z.id]);
	});
});
