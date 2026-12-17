import { describe, expect, it } from "vitest";
import {
	dateSpan,
	loadingLine,
	monthSeries,
	pageLinks,
	resultSentence,
	spanProblem,
	withDefaultSpan,
	withoutDefaultSpan,
} from "./explore";
import { NO_FILTERS } from "./filters-url";

const RANGE = { first: "2024-01-01", last: "2026-12-15" };

describe("resultSentence", () => {
	it("states the count, the dates, the groups and the words", () => {
		expect(
			resultSentence(
				1204,
				{ from: "2026-01-01", groups: ["traffic"], classifications: [], q: "bicycle" },
				RANGE,
			),
		).toBe("1,204 reports from 1 January to 15 December 2026 in Traffic matching “bicycle”.");
	});

	it("uses the whole span of the data when no dates are chosen", () => {
		expect(resultSentence(9032, NO_FILTERS, RANGE)).toBe(
			"9,032 reports from 1 January 2024 to 15 December 2026.",
		);
	});

	it("names several groups and classifications in plain English", () => {
		expect(
			resultSentence(
				3,
				{
					from: "2026-11-30",
					to: "2026-11-30",
					groups: ["property", "welfare", "other"],
					classifications: ["THEFT", "FRAUD"],
				},
				RANGE,
			),
		).toBe(
			"3 reports on 30 November 2026 in Property, Welfare and health or Other classified THEFT or FRAUD.",
		);
	});

	it("is singular for one and says none for zero", () => {
		expect(resultSentence(1, { ...NO_FILTERS, to: "2024-01-31" }, RANGE)).toBe(
			"1 report from 1 to 31 January 2024.",
		);
		expect(resultSentence(0, { ...NO_FILTERS, q: "zebra" }, RANGE)).toBe(
			"No reports from 1 January 2024 to 15 December 2026 matching “zebra”.",
		);
	});
});

describe("dateSpan", () => {
	it("writes the year once when both dates share it", () => {
		expect(dateSpan("2026-03-04", "2026-05-06", RANGE)).toBe("from 4 March to 6 May 2026");
		expect(dateSpan("2024-12-30", "2026-01-02", RANGE)).toBe(
			"from 30 December 2024 to 2 January 2026",
		);
	});

	it("never lets the data's end cross a date that was given", () => {
		expect(dateSpan("2027-01-01", undefined, RANGE)).toBe("from 1 January 2027 onwards");
		expect(dateSpan(undefined, "2023-06-30", RANGE)).toBe("up to 30 June 2023");
		expect(dateSpan("2026-12-15", undefined, RANGE)).toBe("on 15 December 2026");
		expect(dateSpan(undefined, "2024-01-01", RANGE)).toBe("on 1 January 2024");
		expect(resultSentence(0, { ...NO_FILTERS, from: "2027-01-01" }, RANGE)).toBe(
			"No reports from 1 January 2027 onwards.",
		);
	});
});

describe("monthSeries", () => {
	const covered = ["2024-11", "2024-12", "2026-01", "2026-02"].map((month) => ({
		month,
		count: 1,
	}));

	it("leaves months no report covers as gaps and fills covered months with zero", () => {
		const { points } = monthSeries(
			{ ...NO_FILTERS, from: "2024-11-01", to: "2026-02-28" },
			RANGE,
			covered,
			[
				{ month: "2024-11", count: 4 },
				{ month: "2026-02", count: 2 },
			],
		);
		expect(points).toHaveLength(16);
		expect(points[0]).toEqual({ month: "2024-11", count: 4 });
		expect(points[1]).toEqual({ month: "2024-12", count: 0 });
		expect(points[2]).toEqual({ month: "2025-01", count: null });
		expect(points.at(-1)).toEqual({ month: "2026-02", count: 2 });
	});

	it("marks the last month partial when the span stops before its end", () => {
		expect(monthSeries({ ...NO_FILTERS, from: "2026-12-01" }, RANGE, [], []).partialThrough).toBe(
			"2026-12-15",
		);
		expect(
			monthSeries({ ...NO_FILTERS, to: "2026-02-28" }, RANGE, [], []).partialThrough,
		).toBeUndefined();
		expect(monthSeries({ ...NO_FILTERS, to: "2026-02-10" }, RANGE, [], []).partialThrough).toBe(
			"2026-02-10",
		);
	});

	it("is empty when the span misses the data", () => {
		expect(monthSeries({ ...NO_FILTERS, from: "2027-01-01" }, RANGE, [], []).points).toEqual([]);
	});
});

describe("withDefaultSpan", () => {
	it("means the latest twelve months when no date is given", () => {
		expect(withDefaultSpan({ ...NO_FILTERS, q: "dog" }, RANGE)).toEqual({
			...NO_FILTERS,
			q: "dog",
			from: "2025-12-16",
		});
	});

	it("is left out of the address again", () => {
		expect(withoutDefaultSpan({ ...NO_FILTERS, from: "2025-12-16" }, RANGE)).toEqual(NO_FILTERS);
		const other = { ...NO_FILTERS, from: "2025-12-17" };
		expect(withoutDefaultSpan(other, RANGE)).toBe(other);
		const closed = { ...NO_FILTERS, from: "2025-12-16", to: "2026-01-01" };
		expect(withoutDefaultSpan(closed, RANGE)).toBe(closed);
	});

	it("keeps any date that was given", () => {
		const onlyTo = { ...NO_FILTERS, to: "2024-03-31" };
		expect(withDefaultSpan(onlyTo, RANGE)).toBe(onlyTo);
	});
});

describe("spanProblem", () => {
	it("explains a start after the end, and nothing else", () => {
		expect(spanProblem({ ...NO_FILTERS, from: "2026-06-01", to: "2026-01-01" })).toBe(
			"The start date, 1 June 2026, is after the end date, 1 January 2026.",
		);
		expect(spanProblem({ ...NO_FILTERS, from: "2026-06-01", to: "2026-06-01" })).toBeNull();
		expect(spanProblem({ ...NO_FILTERS, from: "2026-06-01" })).toBeNull();
	});
});

describe("loadingLine", () => {
	it("names the years still on their way", () => {
		expect(loadingLine(["2024"])).toBe("Loading the reports for 2024…");
		expect(loadingLine(["2024", "2026"])).toBe("Loading the reports for 2024 and 2026…");
	});
});

describe("pageLinks", () => {
	it("shows the ends and the neighbours of the current page", () => {
		expect(pageLinks(1, 1)).toEqual([1]);
		expect(pageLinks(1, 3)).toEqual([1, 2, 3]);
		expect(pageLinks(5, 20)).toEqual([1, "gap", 4, 5, 6, "gap", 20]);
		expect(pageLinks(20, 20)).toEqual([1, "gap", 19, 20]);
	});
});
