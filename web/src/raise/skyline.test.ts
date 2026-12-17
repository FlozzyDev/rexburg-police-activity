import { describe, expect, it } from "vitest";
import type { ReportRow } from "../../../src/api/types";
import { layout } from "../ledger/layouts";
import { made } from "../ledger/made-reports";
import { groupRank } from "../lib/groups";
import { skyline } from "./skyline";

const M = { lineHeight: 18, charWidth: 7.2 };
const perDay = (n: number) => 4 + ((n * 5) % 11);
// The 68th day of 2024 is 8 March, made the busiest as in the real reports.
const reports = [
	...made("2024-01-01", "2024-12-31", (n) => perDay(n) + (n === 67 ? 30 : 0)),
	...made("2026-01-01", "2026-11-30", perDay),
];
const placed = layout(reports, { width: 1160, height: 700 }, { name: "wall" }, M);
const sky = skyline(reports, placed);

describe("skyline", () => {
	it("has one box per report and none missing", () => {
		expect(sky.column.length).toBe(reports.length);
		expect(sky.level.length).toBe(reports.length);
		expect(sky.missing).toBe(0);
		expect(sky.columns.reduce((sum, c) => sum + c.count, 0)).toBe(reports.length);
	});

	it("makes each day a column as tall as its reports, the busiest the tallest", () => {
		const counts = new Map<string, number>();
		for (const r of reports) counts.set(r.date, (counts.get(r.date) ?? 0) + 1);
		expect(sky.columns.length).toBe(counts.size);
		for (const c of sky.columns) {
			expect(c.count).toBe(counts.get(c.date));
			const levels = [];
			for (let i = c.first; i < c.first + c.count; i++) levels.push(sky.level[i]);
			expect(levels).toEqual([...Array(c.count).keys()]);
		}
		const busiest = [...counts].sort((a, b) => b[1] - a[1])[0] as [string, number];
		expect(busiest[0]).toBe("2024-03-08");
		const tallest = sky.columns.reduce((a, b) => (b.count > a.count ? b : a));
		expect(tallest.date).toBe("2024-03-08");
		expect(sky.tallest).toBe(busiest[1]);
	});

	it("stacks a column's boxes bottom up: Other first, then the fixed group order", () => {
		const day = sky.columns.find((c) => c.date === "2024-03-08");
		if (!day) throw new Error("no column for 2024-03-08");
		const groups = Array.from(sky.group.slice(day.first, day.first + day.count));
		const expected = reports
			.filter((r: ReportRow) => r.date === "2024-03-08")
			.map((r) => groupRank(r.group))
			.sort((a, b) => (a === 6 ? -1 : a) - (b === 6 ? -1 : b));
		expect(groups).toEqual(expected);
		const others = groups.filter((g) => g === 6).length;
		expect(others).toBeGreaterThan(0);
		expect(groups.slice(0, others).every((g) => g === 6)).toBe(true);
		const rest = groups.slice(others);
		expect(rest).toEqual([...rest].sort((a, b) => a - b));
		expect(new Set(groups).size).toBeGreaterThan(1);
	});

	it("stands each column on its flat cell, so the raised view starts where the marks are", () => {
		const i = reports.findIndex((r) => r.date === "2024-07-04");
		const column = sky.columns.find((c) => c.date === "2024-07-04");
		expect(column?.x).toBeCloseTo(placed.positions[2 * i] as number, 3);
		expect(column?.z).toBeCloseTo(placed.positions[2 * i + 1] as number, 3);
	});

	it("sets the two years as two plates with the unpublished year as a slab between", () => {
		expect(sky.plates.map((p) => p.year)).toEqual(["2024", "2026"]);
		const [a, b] = sky.plates;
		const [slab] = sky.slabs;
		if (!a || !b || !slab) throw new Error("expected two plates and a slab");
		expect(sky.slabs).toHaveLength(1);
		expect(a.y + a.height).toBeLessThanOrEqual(slab.y);
		expect(slab.y + slab.height).toBeLessThanOrEqual(b.y);
		for (const c of sky.columns) {
			const plate = c.date.startsWith("2024") ? a : b;
			expect(c.x).toBeGreaterThanOrEqual(plate.x);
			expect(c.z + c.depth).toBeLessThanOrEqual(plate.y + plate.height);
		}
	});

	it("makes the tallest column a share of the wall's depth", () => {
		expect(sky.tallest * sky.unit).toBeCloseTo(0.4 * sky.bounds.height, 3);
	});
});
