import { describe, expect, it } from "vitest";
import { dayNumber, daysInMonth, partialMonth, weekdayOf } from "./dates";

describe("dayNumber", () => {
	it("counts whole days from 1970-01-01", () => {
		expect(dayNumber("1970-01-01")).toBe(0);
		expect(dayNumber("1970-01-02")).toBe(1);
		expect(dayNumber("2024-03-01") - dayNumber("2024-02-28")).toBe(2);
		expect(dayNumber("2026-03-01") - dayNumber("2026-02-28")).toBe(1);
		expect(dayNumber("2027-01-01") - dayNumber("2026-01-01")).toBe(365);
	});

	it("gives the weekday, Sunday first", () => {
		expect(weekdayOf(dayNumber("2024-01-01"))).toBe(1);
		expect(weekdayOf(dayNumber("2026-12-16"))).toBe(3);
		expect(weekdayOf(dayNumber("2025-01-05"))).toBe(0);
		expect(weekdayOf(dayNumber("1969-12-31"))).toBe(3);
	});
});

describe("months", () => {
	it("knows their length and when the reports stop early", () => {
		expect(daysInMonth("2024-02")).toBe(29);
		expect(daysInMonth("2026-02")).toBe(28);
		expect(daysInMonth("2026-12")).toBe(31);
		expect(partialMonth("2026-12-15")).toBe("2026-12");
		expect(partialMonth("2026-11-30")).toBeNull();
		expect(partialMonth("2024-02-29")).toBeNull();
	});
});
