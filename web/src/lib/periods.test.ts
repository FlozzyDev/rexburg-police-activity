import { describe, expect, it } from "vitest";
import { dayNumber } from "../ledger/dates";
import { NO_FILTERS } from "./filters-url";
import {
	addDays,
	addMonths,
	chosenPreset,
	dateOfDay,
	dayCount,
	monthPresets,
	openYear,
	periodPresets,
} from "./periods";

const RANGE = { first: "2024-01-01", last: "2026-12-15" };
const MONTHS = ["2024-01", "2024-02", "2026-01", "2026-11", "2026-12"].map((month) => ({
	month,
	count: 1,
}));

describe("day sums", () => {
	it("turns a day number back into its date", () => {
		for (const date of ["1970-01-01", "2024-02-29", "2025-12-31", "2026-03-01", "1999-12-31"])
			expect(dateOfDay(dayNumber(date))).toBe(date);
	});

	it("adds days and months across ends of months, years and leap days", () => {
		expect(addDays("2024-12-31", 1)).toBe("2025-01-01");
		expect(addDays("2024-03-01", -1)).toBe("2024-02-29");
		expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
		expect(addMonths("2026-01-15", -1)).toBe("2025-12-15");
		expect(addMonths("2024-02-29", -12)).toBe("2023-02-28");
		expect(dayCount({ from: "2024-01-01", to: "2024-12-31" })).toBe(366);
	});
});

describe("periodPresets", () => {
	const presets = periodPresets(RANGE, MONTHS);
	const byId = (id: string) => presets.find((p) => p.id === id);

	it("offers all, each year with reports, and spans back from the last report", () => {
		expect(presets.map((p) => p.label)).toEqual([
			"All",
			"2024",
			"2026",
			"Last 12 months",
			"Last 90 days",
			"Last 30 days",
			"This month so far",
		]);
		expect([byId("all")?.from, byId("all")?.to]).toEqual(["2024-01-01", undefined]);
		expect(byId("2026")).toMatchObject({ from: "2026-01-01", to: "2026-12-31" });
		expect([byId("12m")?.from, byId("12m")?.to]).toEqual(["2025-12-16", undefined]);
	});

	it("counts the last 30 and 90 days back from the last report and labels their dates", () => {
		expect(byId("30d")).toEqual({
			id: "30d",
			label: "Last 30 days",
			dates: "16 Nov to 15 Dec 2026",
			from: "2026-11-16",
			to: "2026-12-15",
		});
		expect(byId("90d")).toMatchObject({ from: "2026-09-17", to: "2026-12-15" });
		expect(dayCount({ from: "2026-09-17", to: "2026-12-15" })).toBe(90);
		expect(byId("month")).toMatchObject({
			from: "2026-12-01",
			to: "2026-12-15",
			dates: "1 to 15 Dec 2026",
		});
	});

	it("writes chip dates short, with each year once", () => {
		expect(byId("all")?.dates).toBe("1 Jan 2024 to 15 Dec 2026");
		expect(byId("12m")?.dates).toBe("16 Dec 2025 to 15 Dec 2026");
	});

	it("keeps the twelve months right on a month's last day and a leap day", () => {
		const dec31 = periodPresets({ ...RANGE, last: "2026-12-31" }, MONTHS);
		expect(dec31.find((p) => p.id === "12m")?.from).toBe("2026-01-01");
		const leap = periodPresets({ ...RANGE, last: "2028-02-29" }, MONTHS);
		expect(leap.find((p) => p.id === "12m")?.from).toBe("2027-03-01");
	});

	it("never reaches before the first report", () => {
		const short = periodPresets({ first: "2026-12-01", last: "2026-12-15" }, MONTHS);
		expect(short.find((p) => p.id === "90d")?.from).toBe("2026-12-01");
	});

	it("names the chosen preset only when both dates match, so a custom range has none", () => {
		expect(chosenPreset(presets, { ...NO_FILTERS, from: "2024-01-01", to: "2024-12-31" })).toBe(
			"2024",
		);
		expect(chosenPreset(presets, { ...NO_FILTERS, from: "2025-12-16" })).toBe("12m");
		expect(chosenPreset(presets, { ...NO_FILTERS, from: "2024-01-01", to: "2024-12-30" })).toBe(
			null,
		);
	});
});

describe("monthPresets", () => {
	it("lists all twelve months, marking those without reports", () => {
		const months = monthPresets("2026", MONTHS);
		expect(months).toHaveLength(12);
		expect(months[1]).toEqual({
			id: "2026-02",
			label: "Feb",
			name: "February 2026",
			from: "2026-02-01",
			to: "2026-02-28",
			published: false,
		});
		expect(months.filter((m) => m.published).map((m) => m.id)).toEqual([
			"2026-01",
			"2026-11",
			"2026-12",
		]);
	});

	it("opens the year that holds the chosen dates", () => {
		const years = ["2024", "2026"];
		expect(openYear({ ...NO_FILTERS, from: "2026-11-01", to: "2026-11-30" }, years)).toBe("2026");
		expect(openYear({ ...NO_FILTERS, from: "2025-11-01", to: "2025-11-30" }, years)).toBe(null);
		expect(openYear({ ...NO_FILTERS, from: "2024-11-01", to: "2026-11-30" }, years)).toBe(null);
		expect(openYear({ ...NO_FILTERS, from: "2026-11-01" }, years)).toBe(null);
	});
});
