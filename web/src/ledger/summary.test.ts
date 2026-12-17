import { describe, expect, it } from "vitest";
import { made } from "./made-reports";
import { markLine, summarise } from "./summary";

const all = (marks: number) => ({ marks, thinned: 1, thinnedDays: 0 });

const rows = [
	...made("2024-01-01", "2024-01-14", (n) => (n === 2 ? 5 : 1)),
	...made("2026-01-01", "2026-01-03", () => 1),
];

describe("summarise", () => {
	it("says what the calendar shows and its busiest day", () => {
		const s = summarise(rows, { name: "wall" }, all(21));
		expect(s.sentence).toBe(
			"21 reports from 1 January 2024 to 3 January 2026, set out as a calendar, weeks running across and days of the week down. The most on one day was 5 reports, on 3 January 2024. No reports were published for 2025. 21 marks, one for each report.",
		);
		expect(s.rows).toEqual([
			{ label: "January 2024", count: 18 },
			{ label: "January 2026", count: 3 },
		]);
	});

	it("counts weekdays and names the most and fewest", () => {
		const s = summarise(rows, { name: "weekdays" }, all(21));
		expect(s.rows.find((r) => r.label === "Wednesday")?.count).toBe(5 + 1);
		expect(s.sentence).toContain("Wednesday has the most (6)");
	});

	it("names the largest group and the thinning", () => {
		const s = summarise(rows, { name: "groups" }, { marks: 9, thinned: 3, thinnedDays: 0 });
		expect(s.rows).toHaveLength(7);
		expect(s.rows.reduce((a, r) => a + r.count, 0)).toBe(21);
		expect(s.sentence).toMatch(/9 marks for 21 reports: one for every 3 or fewer in a group\.$/);
	});

	it("puts the two periods side by side", () => {
		const s = summarise(
			rows,
			{
				name: "split",
				inner: "months",
				a: { label: "2024", includes: (r) => r.date.startsWith("2024") },
				b: { label: "2026", includes: (r) => r.date.startsWith("2026") },
			},
			all(21),
		);
		expect(
			s.sentence.startsWith("2024, 18 reports, beside 2026, 3 reports, each stacked by month."),
		).toBe(true);
		expect(s.rows).toEqual([
			{ label: "2024", count: 18 },
			{ label: "2026", count: 3 },
		]);
	});

	it("says a month the reports stop in is not whole", () => {
		const late = made("2026-11-20", "2026-12-15", () => 1);
		expect(summarise(late, { name: "months" }, all(late.length)).sentence).toContain(
			"December 2026 runs only through 15 December, so its stack is not a whole month.",
		);
		expect(summarise(late, { name: "wall" }, all(late.length)).sentence).not.toContain("runs only");
	});

	it("has words for nothing", () => {
		expect(summarise([], { name: "wall" }, all(0))).toEqual({
			sentence: "There are no reports to show.",
			rows: [],
		});
	});
});

describe("markLine", () => {
	const spec = {
		name: "split",
		inner: "wall",
		a: { label: "2024", includes: (r: { date: string }) => r.date.startsWith("2024-01-0") },
		b: { label: "2026", includes: (r: { date: string }) => r.date.startsWith("2026") },
	} as const;

	it("never says one mark each when reports are left out or thinned", () => {
		expect(markLine(rows, spec, all(16))).toBe(
			"16 marks, one for each report. 5 reports outside the two periods are not shown.",
		);
		expect(markLine(rows, { name: "wall" }, { marks: 14, thinned: 2, thinnedDays: 0 })).toBe(
			"14 marks for 21 reports: one for every 2 or fewer on a day.",
		);
		expect(markLine(rows, { name: "wall" }, { marks: 19, thinned: 1, thinnedDays: 1 })).toBe(
			"19 marks for 21 reports. On the busiest day, fewer marks are drawn so each stays visible.",
		);
	});
});
