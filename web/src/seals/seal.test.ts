import { describe, expect, it } from "vitest";
import {
	coverage,
	RARE,
	type Shares,
	sealDescription,
	sealGeometry,
	shares,
	type Tally,
	tallyByClassification,
} from "./seal";

const months2024 = Array.from({ length: 12 }, (_, i) => `2024-${String(i + 1).padStart(2, "0")}`);
const months2026 = months2024.map((m) => m.replace("2024", "2026"));
const published = coverage([...months2024, ...months2026], "2024-01-01", "2026-12-15");

function even(n: number): number[] {
	return Array.from({ length: n }, () => 1 / n);
}

describe("coverage", () => {
	it("counts the days each calendar month and weekday is published, across years", () => {
		expect(published.byMonth[0]).toBe(62);
		expect(published.byMonth[1]).toBe(29 + 28);
		// December 2026 is published only to the 15th.
		expect(published.byMonth[11]).toBe(31 + 15);
		const days = published.byMonth.reduce((a, b) => a + b, 0);
		expect(days).toBe(366 + 365 - 16);
		expect(published.byWeekday.reduce((a, b) => a + b, 0)).toBe(days);
	});

	it("leaves out a year that was not published and the days before the first report", () => {
		const late = coverage(["2026-03", "2026-04"], "2026-03-10", "2026-04-30");
		expect(late.byMonth).toEqual([0, 0, 22, 30, 0, 0, 0, 0, 0, 0, 0, 0]);
	});
});

describe("tallyByClassification", () => {
	it("counts each classification by calendar month and weekday", () => {
		const tallies = tallyByClassification([
			{ date: "2026-12-13", classification: "THEFT" },
			{ date: "2024-12-15", classification: "THEFT" },
			{ date: "2026-03-02", classification: "FRAUD" },
		]);
		const theft = tallies.get("THEFT");
		expect(theft?.count).toBe(2);
		expect(theft?.byMonth[11]).toBe(2);
		// 13 December 2026 and 15 December 2024 were both Sundays.
		expect(theft?.byWeekday).toEqual([2, 0, 0, 0, 0, 0, 0]);
		expect(tallies.get("FRAUD")?.byWeekday[1]).toBe(1);
	});
});

describe("shares", () => {
	it("corrects for the days each month is published, so a steady rate reads as even", () => {
		const steady: Tally = {
			count: 0,
			byMonth: published.byMonth.map((d) => d * 3),
			byWeekday: published.byWeekday.map((d) => d * 3),
		};
		const s = shares(steady, published);
		for (const share of s.byMonth) expect(share).toBeCloseTo(1 / 12, 10);
		for (const share of s.byWeekday) expect(share).toBeCloseTo(1 / 7, 10);
	});

	it("does not let a partial December look quieter than it is", () => {
		const tally: Tally = { count: 0, byMonth: [62, ...Array(10).fill(0), 46], byWeekday: even(7) };
		const s = shares(tally, published);
		expect(s.byMonth[0]).toBeCloseTo(0.5, 10);
		expect(s.byMonth[11]).toBeCloseTo(0.5, 10);
	});

	it("is all zero for a classification with no reports", () => {
		const none: Tally = { count: 0, byMonth: Array(12).fill(0), byWeekday: Array(7).fill(0) };
		expect(shares(none, published).byMonth.every((v) => v === 0)).toBe(true);
	});
});

const seasonal: Shares = {
	byMonth: [0.05, 0.05, 0.2, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.25, 0.1, 0.05],
	byWeekday: [0.05, 0.15, 0.15, 0.15, 0.2, 0.2, 0.1],
};

describe("sealGeometry", () => {
	it("draws a plain small disc for a rare classification", () => {
		expect(sealGeometry(RARE - 1, 1700, seasonal)).toEqual({ kind: "rare", radius: 6 });
	});

	it("sizes by the square root of the count above a floor", () => {
		const largest = sealGeometry(1600, 1600, seasonal);
		const quarter = sealGeometry(400, 1600, seasonal);
		const small = sealGeometry(12, 1600, seasonal);
		expect(largest.radius).toBe(48);
		expect(quarter.radius).toBeCloseTo(48 * (0.2 + 0.8 * 0.5), 10);
		expect(small.radius).toBeCloseTo(48 * (0.2 + 0.8 * Math.sqrt(12 / 1600)), 10);
		expect(small.radius).toBeGreaterThan(48 * 0.2);
	});

	it("gives the busiest month the longest petal and the quietest weekday the shortest tick", () => {
		const g = sealGeometry(1600, 1600, seasonal);
		if (g.kind !== "seal") throw new Error("expected a seal");
		expect(g.petals).toHaveLength(12);
		const outer = (path: string) => {
			const [, x, y] = /L([\d.]+) ([\d.]+)A/.exec(path) ?? [];
			return Math.hypot(Number(x) - 50, Number(y) - 50);
		};
		const lengths = g.petals.map((p) => outer(p.path));
		expect(lengths.indexOf(Math.max(...lengths))).toBe(9);
		expect(Math.max(...lengths)).toBeCloseTo(48 * 0.78, 1);
		const ticks = g.ticks.map((t) => Math.hypot(t.x2 - t.x1, t.y2 - t.y1));
		expect(ticks.indexOf(Math.min(...ticks))).toBe(0);
		// January's petal points straight up.
		expect(g.petals[0]?.path.startsWith("M")).toBe(true);
		expect(g.ticks[0]?.x1).toBe(50);
	});

	it("leaves out a month with no reports and draws only the ring before the reports load", () => {
		const gap = sealGeometry(100, 1600, { ...seasonal, byMonth: [0, ...even(11)] });
		if (gap.kind !== "seal") throw new Error("expected a seal");
		expect(gap.petals.map((p) => p.month)).not.toContain(0);
		expect(sealGeometry(100, 1600, null)).toMatchObject({ kind: "seal", petals: [], ticks: [] });
	});
});

describe("sealDescription", () => {
	it("names the two busiest months in calendar order and the quietest weekday", () => {
		expect(sealDescription(seasonal)).toBe("Most common in March and October; fewest on Sundays.");
	});

	it("names one month when only one has reports", () => {
		const one: Shares = { byMonth: [0, 0, 1, ...Array(9).fill(0)], byWeekday: seasonal.byWeekday };
		expect(sealDescription(one)).toBe("Most common in March; fewest on Sundays.");
	});

	it("never names a month without reports, nor one picked from a tie", () => {
		const tiedSecond: Shares = {
			byMonth: [0.5, 0.25, 0.25, ...Array(9).fill(0)],
			byWeekday: seasonal.byWeekday,
		};
		expect(sealDescription(tiedSecond)).toBe("Most common in January; fewest on Sundays.");
		const two: Shares = {
			byMonth: [0, 0.5, 0, 0, 0.5, ...Array(7).fill(0)],
			byWeekday: seasonal.byWeekday,
		};
		expect(sealDescription(two)).toBe("Most common in February and May; fewest on Sundays.");
	});

	it("leaves out the weekday when the quietest days are tied", () => {
		const tied: Shares = { byMonth: seasonal.byMonth, byWeekday: [0, 0.2, 0.2, 0.2, 0.2, 0.2, 0] };
		expect(sealDescription(tied)).toBe("Most common in March and October.");
	});

	it("says there is no peak when nothing stands out", () => {
		expect(sealDescription({ byMonth: even(12), byWeekday: even(7) })).toBe(
			"Spread across the year and the week with no clear peak.",
		);
	});
});
