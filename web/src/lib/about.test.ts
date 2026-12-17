import { describe, expect, it } from "vitest";
import { chipStep, currentSection, dateSpan } from "./about";

describe("chipStep", () => {
	it("sizes in three steps on a log scale of the largest count", () => {
		const largest = 1697;
		expect(chipStep(1697, largest)).toBe(3);
		expect(chipStep(143, largest)).toBe(3);
		expect(chipStep(142, largest)).toBe(2);
		expect(chipStep(12, largest)).toBe(2);
		expect(chipStep(11, largest)).toBe(1);
		expect(chipStep(1, largest)).toBe(1);
		expect(chipStep(0, largest)).toBe(1);
	});

	it("gives every chip the top step when nothing is larger than one report", () => {
		expect(chipStep(1, 1)).toBe(3);
	});
});

describe("currentSection", () => {
	it("is the last section whose top has passed the line", () => {
		expect(currentSection([100, 600, 1200], 300)).toBe(0);
		expect(currentSection([-500, 200, 900], 300)).toBe(1);
		expect(currentSection([-1500, -800, -10], 300)).toBe(2);
	});

	it("is the first section before any has reached the line", () => {
		expect(currentSection([400, 900], 300)).toBe(0);
	});
});

describe("dateSpan", () => {
	it("writes the years as the figure and the dates under it", () => {
		expect(dateSpan({ firstDate: "2024-01-01", lastDate: "2026-12-15" })).toEqual({
			value: "2024–26",
			label: "1 January 2024 to 15 December 2026",
		});
		expect(dateSpan({ firstDate: "2026-01-01", lastDate: "2026-03-01" })?.value).toBe("2026");
		expect(dateSpan({ firstDate: null, lastDate: null })).toBeNull();
	});
});
