import { describe, expect, it } from "vitest";
import type { ReportRow } from "../../../src/api/types";
import { dayNumber } from "./dates";
import { type Box, layout, type Placed } from "./layouts";
import { made } from "./made-reports";

const M = { lineHeight: 18, charWidth: 7.2 };
const DAY0 = dayNumber("2024-01-01");

// The date `n` days after the day number `from`, counted from a list made for the purpose.
function dateAfter(from: number, n: number): string {
	const all = made("2024-01-01", "2025-12-31", () => 1);
	return (all[from - DAY0 + n] as ReportRow).date;
}
// About as many a day as the real reports.
const busy = (n: number) => 6 + ((n * 7) % 13);
const oneYear = made("2024-01-01", "2024-12-31", busy);
const oneMonth = made("2024-03-01", "2024-03-31", busy);
const twoYears = [...oneYear, ...made("2026-01-01", "2026-11-30", busy)];

function right(p: Placed): number {
	let max = 0;
	for (let i = 0; i < p.positions.length; i += 2) {
		const x = p.positions[i] as number;
		if (!Number.isNaN(x)) max = Math.max(max, x + (p.sizes[i / 2] as number));
	}
	return max;
}

function inside(p: Placed, box: Box): boolean {
	for (let i = 0; i < p.positions.length / 2; i++) {
		const x = p.positions[2 * i] as number;
		const y = p.positions[2 * i + 1] as number;
		if (Number.isNaN(x)) continue;
		if (x < 0 || y < 0 || x + p.size > box.width + 1e-6 || y + p.size > box.height + 1e-6)
			return false;
	}
	return true;
}

// Rows of month names: a year on one row names all its months on one line.
const monthLines = (p: Placed) =>
	new Set(p.labels.filter((l) => l.kind === "month").map((l) => l.y));

describe("a calendar uses the width it is given", () => {
	const wide: Box = { width: 1160, height: 640 };
	const phone: Box = { width: 342, height: 1400 };

	it("keeps one year on one row at 1160px, across most of the width", () => {
		const p = layout(oneYear, wide, { name: "wall" }, M);
		expect(monthLines(p).size).toBe(1);
		expect(p.size).toBeGreaterThanOrEqual(3);
		expect(right(p)).toBeGreaterThan(0.8 * wide.width);
		expect(p.marks).toBe(oneYear.length);
		expect(inside(p, wide)).toBe(true);
	});

	it("wraps one year at 342px, still one mark per report inside the box", () => {
		const p = layout(oneYear, phone, { name: "wall" }, M);
		expect(monthLines(p).size).toBeGreaterThan(1);
		expect(p.marks).toBe(oneYear.length);
		expect(inside(p, phone)).toBe(true);
	});

	it("draws one month over its own weeks, with the largest marks, at 1160px and 342px", () => {
		for (const box of [wide, phone]) {
			const p = layout(oneMonth, box, { name: "wall" }, M);
			expect(p.labels.filter((l) => l.kind === "month").map((l) => l.text)).toEqual(["MAR"]);
			expect(p.size).toBe(8);
			expect(p.marks).toBe(oneMonth.length);
			expect(inside(p, box)).toBe(true);
			// Six weeks: from the one of Sunday 25 February to the one of Sunday 31 March.
			expect(p.cells.length).toBe(31);
			const columns = new Set(p.cells.map((c) => c.x));
			expect(columns.size).toBe(6);
			// The month uses the width it is given, not a cluster at the left.
			expect(right(p)).toBeGreaterThan(0.85 * box.width);
		}
	});

	it("runs a period across a year's end as one strip, naming both years", () => {
		const rows = made("2024-12-10", "2025-01-20", busy);
		for (const box of [wide, phone]) {
			const p = layout(rows, box, { name: "wall" }, M);
			expect(p.labels.filter((l) => l.kind === "year").map((l) => l.text)).toEqual([
				"2024",
				"2025",
			]);
			expect(p.labels.filter((l) => l.kind === "month").map((l) => l.text)).toEqual(["DEC", "JAN"]);
			expect(monthLines(p).size).toBe(1);
			expect(p.bands).toEqual([]);
			// Sunday 8 December to Sunday 19 January: seven weeks, one column each.
			expect(new Set(p.cells.map((c) => c.x)).size).toBe(7);
			expect(right(p)).toBeGreaterThan(0.9 * box.width);
			expect(p.marks).toBe(rows.length);
			expect(inside(p, box)).toBe(true);
		}
	});

	it("never shrinks the marks by more than a pixel when a period grows by a day", () => {
		const from = dayNumber("2024-03-01");
		const sizes = new Map<number, number>();
		for (const box of [wide, phone]) {
			let before = 0;
			for (let length = 60; length <= 140; length++) {
				const rows = made("2024-03-01", dateAfter(from, length - 1), busy);
				const size = layout(rows, box, { name: "wall" }, M).size;
				if (box === wide) sizes.set(length, size);
				expect(size, `${length} days at ${box.width}px`).toBeGreaterThanOrEqual(before - 1);
				before = size;
			}
		}
		expect(sizes.get(98)).toBeGreaterThanOrEqual((sizes.get(97) ?? 0) - 1);
		expect(sizes.get(120)).toBeGreaterThanOrEqual(5);
	});

	it("keeps two years one row each at 1160px and inside the box at 342px", () => {
		const p = layout(twoYears, wide, { name: "wall" }, M);
		expect(monthLines(p).size).toBe(2);
		expect(p.marks).toBe(twoYears.length);
		expect(inside(p, wide)).toBe(true);
		const q = layout(twoYears, phone, { name: "wall" }, M);
		expect(q.marks).toBe(twoYears.length);
		expect(inside(q, phone)).toBe(true);
	});
});

describe("cells", () => {
	const p = layout(twoYears, { width: 1160, height: 640 }, { name: "wall" }, M);

	it("gives every day with reports one cell, holding that day's marks", () => {
		const days = new Set(twoYears.map((r) => r.date));
		expect(p.cells.length).toBe(days.size);
		const byDay = new Map(p.cells.map((c) => [c.day, c]));
		const firstOf = (date: string) => twoYears.findIndex((r) => r.date === date);
		const i = firstOf("2024-03-08");
		const near = (a: number, b: number) => Math.abs(a - b) < 1e-3;
		const cell = p.cells.find(
			(c) => near(c.x, p.positions[2 * i] as number) && near(c.y, p.positions[2 * i + 1] as number),
		);
		expect(cell?.day).toBe(dayNumber("2024-03-08"));
		expect(byDay.size).toBe(days.size);
		for (let i = 0; i < twoYears.length; i++) {
			const x = p.positions[2 * i] as number;
			const y = p.positions[2 * i + 1] as number;
			const e = 1e-3;
			const cell = p.cells.find(
				(c) => x >= c.x - e && x < c.x + c.width && y >= c.y - e && y < c.y + c.height,
			);
			expect(cell, (twoYears[i] as ReportRow).date).toBeDefined();
		}
	});

	it("gives other arrangements none", () => {
		expect(layout(twoYears, { width: 1160, height: 640 }, { name: "months" }, M).cells).toEqual([]);
	});
});

describe("fill", () => {
	const box: Box = { width: 830, height: 650 };

	it("grows the calendar to the box's height with larger marks, one per report", () => {
		const plain = layout(twoYears, box, { name: "wall" }, M);
		const filled = layout(twoYears, box, { name: "wall", fill: true }, M);
		expect(plain.height).toBeLessThan(box.height - 100);
		expect(filled.height).toBeCloseTo(box.height, 3);
		expect(filled.size).toBeGreaterThan(plain.size);
		expect(filled.marks).toBe(twoYears.length);
		expect(inside(filled, box)).toBe(true);
	});

	it("goes past 8px marks when the box is very tall", () => {
		const filled = layout(oneMonth, { width: 1600, height: 1600 }, { name: "wall", fill: true }, M);
		expect(filled.size).toBeGreaterThan(8);
		expect(filled.marks).toBe(oneMonth.length);
	});
});
