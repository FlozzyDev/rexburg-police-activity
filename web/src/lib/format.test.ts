import { describe, expect, it } from "vitest";
import { formatDate, formatMonth, formatNumber, formatPercent } from "./format";

describe("formatNumber", () => {
	it("puts a comma in the thousands", () => {
		expect(formatNumber(9067)).toBe("9,067");
		expect(formatNumber(1234567)).toBe("1,234,567");
		expect(formatNumber(42)).toBe("42");
		expect(formatNumber(0)).toBe("0");
	});
});

describe("formatMonth", () => {
	it("names the month and keeps the year", () => {
		expect(formatMonth("2026-12")).toBe("December 2026");
		expect(formatMonth("2024-01")).toBe("January 2024");
	});

	it("refuses a month that does not exist", () => {
		expect(() => formatMonth("2026-13")).toThrow(RangeError);
	});
});

describe("formatDate", () => {
	it("reads the date as text, with no time zone shift", () => {
		expect(formatDate("2026-12-05")).toBe("5 December 2026");
		expect(formatDate("2024-01-01")).toBe("1 January 2024");
		expect(formatDate("2024-12-31")).toBe("31 December 2024");
	});
});

describe("formatPercent", () => {
	it("rounds to a whole percent", () => {
		expect(formatPercent(0.4231)).toBe("42%");
		expect(formatPercent(1)).toBe("100%");
		expect(formatPercent(0)).toBe("0%");
	});

	it("does not round a small share down to nothing", () => {
		expect(formatPercent(0.003)).toBe("under 1%");
	});
});
