import { describe, expect, it } from "vitest";
import type { ReportRow } from "../../../src/api/types";
import { type Box, type Label, type LayoutSpec, layout, markCount, type Placed } from "./layouts";
import { made } from "./made-reports";

const M = { lineHeight: 18, charWidth: 7.2 };
const WIDE: Box = { width: 1200, height: 900 };

const pos = (p: Placed, i: number) => ({
	x: p.positions[2 * i] as number,
	y: p.positions[2 * i + 1] as number,
});
const indexOf = (rows: ReportRow[], id: string) => rows.findIndex((r) => r.id === id);

// Pairs of marks whose squares intersect, found by a sweep along x.
function overlaps(p: Placed): number {
	const marks: { x: number; y: number; s: number }[] = [];
	for (let i = 0; i < p.positions.length / 2; i++) {
		if (!Number.isNaN(pos(p, i).x)) marks.push({ ...pos(p, i), s: p.sizes[i] as number });
	}
	marks.sort((a, b) => a.x - b.x);
	let n = 0;
	for (let i = 0; i < marks.length; i++) {
		const a = marks[i] as (typeof marks)[number];
		for (let j = i + 1; j < marks.length; j++) {
			const b = marks[j] as (typeof marks)[number];
			if (b.x >= a.x + p.size) break;
			if (b.x < a.x + a.s - 1e-4 && b.y < a.y + a.s - 1e-4 && a.y < b.y + b.s - 1e-4) n++;
		}
	}
	return n;
}

function inside(p: Placed, box: Box): boolean {
	for (let i = 0; i < p.positions.length / 2; i++) {
		const { x, y } = pos(p, i);
		if (Number.isNaN(x)) continue;
		if (x < 0 || y < 0 || x + p.size > box.width + 1e-6 || y + p.size > box.height + 1e-6)
			return false;
	}
	return true;
}

function collide(labels: Label[]): boolean {
	const span = (l: Label) => {
		const w = l.text.length * M.charWidth;
		const left = l.align === "start" ? l.x : l.align === "middle" ? l.x - w / 2 : l.x - w;
		return [left, left + w] as const;
	};
	for (let a = 0; a < labels.length; a++) {
		for (let b = a + 1; b < labels.length; b++) {
			const la = labels[a] as Label;
			const lb = labels[b] as Label;
			if (Math.abs(la.y - lb.y) >= M.lineHeight * 0.75) continue;
			const [a0, a1] = span(la);
			const [b0, b1] = span(lb);
			if (a0 < b1 && b0 < a1) return true;
		}
	}
	return false;
}

const twoYears = [
	...made("2024-01-01", "2024-12-31", (n) => 1 + (n % 9)),
	...made("2026-01-01", "2026-06-30", (n) => 1 + (n % 5)),
];

describe("every layout", () => {
	const specs: LayoutSpec[] = [
		{ name: "wall" },
		{ name: "weekdays" },
		{ name: "months" },
		{ name: "groups" },
		{
			name: "split",
			inner: "wall",
			a: { label: "2024", includes: (r) => r.date.startsWith("2024") },
			b: { label: "2026", includes: (r) => r.date.startsWith("2026") },
		},
	];
	for (const spec of specs) {
		for (const box of [WIDE, { width: 342, height: 1400 }]) {
			it(`${spec.name} at ${box.width}px gives every report its own mark inside the box`, () => {
				const p = layout(twoYears, box, spec, M);
				expect(p.thinned).toBe(1);
				expect(markCount(p.positions)).toBe(twoYears.length);
				expect(overlaps(p)).toBe(0);
				expect(inside(p, box)).toBe(true);
				expect(p.height).toBeLessThanOrEqual(box.height);
				expect(collide(p.labels)).toBe(false);
				for (const l of p.labels) {
					const w = l.text.length * M.charWidth;
					const left = l.align === "start" ? l.x : l.align === "middle" ? l.x - w / 2 : l.x - w;
					expect(left).toBeGreaterThanOrEqual(-1e-6);
					expect(left + w).toBeLessThanOrEqual(box.width + 1e-6);
				}
			});
		}
	}
});

describe("wall", () => {
	const p = layout(twoYears, WIDE, { name: "wall" }, M);

	it("puts days of one week in one column, weekdays down, weeks across", () => {
		const mon = pos(p, indexOf(twoYears, "2024-01-01-0"));
		const tue = pos(p, indexOf(twoYears, "2024-01-02-0"));
		const nextMon = pos(p, indexOf(twoYears, "2024-01-08-0"));
		expect(tue.x).toBe(mon.x);
		expect(tue.y).toBeGreaterThan(mon.y);
		expect(nextMon.x).toBeGreaterThan(mon.x);
		expect(nextMon.y).toBe(mon.y);
	});

	it("stacks a day's reports inside its cell", () => {
		const first = pos(p, indexOf(twoYears, "2024-01-09-0"));
		const second = pos(p, indexOf(twoYears, "2024-01-09-1"));
		expect(second.x - first.x).toBe(p.size + 1);
		expect(second.y).toBe(first.y);
	});

	it("leaves the year without reports as a labelled hatched band", () => {
		const absent = p.labels.filter((l) => l.kind === "absent");
		expect(p.bands).toHaveLength(1);
		const band = p.bands[0];
		expect(absent[0]?.y).toBeGreaterThan(band?.y ?? 0);
		expect(absent[0]?.y).toBeLessThan((band?.y ?? 0) + (band?.height ?? 0));
		expect(absent.map((l) => l.text)).toEqual(["2025 not published"]);
		expect(p.labels.filter((l) => l.kind === "year").map((l) => l.text)).toEqual(["2024", "2026"]);
		const lastOf2024 = pos(p, indexOf(twoYears, "2024-12-31-0")).y;
		const firstOf2026 = pos(p, indexOf(twoYears, "2026-01-01-0")).y;
		expect(absent[0]?.y).toBeGreaterThan(lastOf2024);
		expect(absent[0]?.y).toBeLessThan(firstOf2026);
	});

	it("shapes a cell for an ordinary day: ten reports make a block of rows, not a line", () => {
		const rows = made("2024-01-01", "2024-03-31", (n) => (n === 40 ? 40 : 10));
		const q = layout(rows, WIDE, { name: "wall" }, M);
		const day = rows.map((r, i) => [r, i] as const).filter(([r]) => r.date === "2024-01-10");
		const ys = new Set(day.map(([, i]) => pos(q, i).y));
		const xs = new Set(day.map(([, i]) => pos(q, i).x));
		expect(ys.size).toBeGreaterThanOrEqual(2);
		expect(xs.size).toBeLessThanOrEqual(5);
		expect(xs.size).toBeGreaterThanOrEqual(3);
	});

	it("squeezes a very busy day into its cell with smaller marks", () => {
		const rows = made("2024-01-01", "2024-03-31", (n) => (n === 40 ? 40 : 10));
		const q = layout(rows, WIDE, { name: "wall" }, M);
		const busy = rows.flatMap((r, i) => (r.date === "2024-02-10" ? [i] : []));
		const quiet = rows.flatMap((r, i) => (r.date === "2024-02-09" ? [i] : []));
		expect(busy).toHaveLength(40);
		expect(q.sizes[busy[0] as number]).toBeLessThan(q.size);
		expect(q.sizes[quiet[0] as number]).toBe(q.size);
		const span = (ids: number[], axis: 0 | 1) => {
			const v = ids.map((i) => q.positions[2 * i + axis] as number);
			return Math.max(...v) - Math.min(...v) + (q.sizes[ids[0] as number] as number);
		};
		// The cell is one week across (to the next Saturday) and one weekday down (from Friday),
		// less the 2px gap between cells.
		const first = (date: string) =>
			pos(
				q,
				rows.findIndex((r) => r.date === date),
			);
		const cellW = first("2024-02-17").x - first("2024-02-10").x;
		const cellH = first("2024-02-10").y - first("2024-02-09").y;
		expect(span(busy, 0)).toBeLessThanOrEqual(cellW - 2 + 1e-3);
		expect(span(busy, 1)).toBeLessThanOrEqual(cellH - 2 + 1e-3);
		expect(Math.min(...busy.map((i) => q.sizes[i] as number))).toBeGreaterThanOrEqual(1);
		expect(overlaps(q)).toBe(0);
	});

	it("thins only a day whose squeezed marks would be under 1px, and counts it", () => {
		const rows = made("2024-01-01", "2024-03-31", (n) => (n === 40 ? 900 : 10));
		const q = layout(rows, WIDE, { name: "wall" }, M);
		expect(q.thinned).toBe(1);
		expect(q.thinnedDays).toBe(1);
		expect(q.marks).toBeLessThan(rows.length);
		expect(q.marks).toBeGreaterThan(rows.length - 900);
		for (let i = 0; i < rows.length; i++) {
			if (!Number.isNaN(pos(q, i).x)) expect(q.sizes[i]).toBeGreaterThanOrEqual(1);
		}
		expect(overlaps(q)).toBe(0);
	});

	it("labels the months", () => {
		const months = p.labels.filter((l) => l.kind === "month").map((l) => l.text);
		expect(months.slice(0, 3)).toEqual(["JAN", "FEB", "MAR"]);
		expect(months).toHaveLength(24);
	});
});

describe("calendar arithmetic", () => {
	const every = [
		...made("2024-01-01", "2024-12-31", () => 1),
		...made("2026-01-01", "2026-03-31", () => 1),
	];
	for (const width of [1280, 342]) {
		describe(`at ${width}px`, () => {
			const q = layout(every, { width, height: 4000 }, { name: "wall" }, M);
			const at = (date: string) =>
				pos(
					q,
					every.findIndex((r) => r.date === date),
				);
			const step = at("2024-02-26").y - at("2024-02-25").y;
			const of = (year: string) =>
				every.flatMap((r, i) => (r.date.startsWith(year) ? [pos(q, i)] : []));

			it("puts 2024-02-29 in the Thursday row, in the column of Sunday 2024-02-25", () => {
				expect(step).toBeGreaterThan(0);
				expect(at("2024-02-29").x).toBe(at("2024-02-25").x);
				expect(at("2024-02-29").y - at("2024-02-25").y).toBeCloseTo(4 * step, 5);
			});

			it("puts 2024-12-31 in the last column of 2024, Tuesday row", () => {
				const sunday = at("2024-12-29");
				expect(at("2024-12-31").x).toBe(sunday.x);
				expect(at("2024-12-31").y - sunday.y).toBeCloseTo(2 * step, 5);
				const band = of("2024").filter((m) => m.y >= sunday.y && m.y < sunday.y + 7 * step);
				expect(Math.max(...band.map((m) => m.x))).toBe(sunday.x);
			});

			it("puts 2026-01-01 in column 0, Thursday row", () => {
				expect(at("2026-01-01").x).toBe(Math.min(...of("2026").map((m) => m.x)));
				expect(at("2026-01-01").y - at("2026-01-04").y).toBeCloseTo(4 * step, 5);
				expect(at("2026-01-04").x).toBeGreaterThan(at("2026-01-01").x);
			});
		});
	}
});

describe("thinning", () => {
	it("keeps one report in every n when 2px marks do not fit, and says so", () => {
		const box = { width: 342, height: 300 };
		const p = layout(twoYears, box, { name: "wall" }, M);
		expect(p.size).toBe(2);
		expect(p.thinned).toBeGreaterThan(1);
		expect(markCount(p.positions)).toBeLessThan(twoYears.length);
		expect(markCount(p.positions)).toBeGreaterThanOrEqual(twoYears.length / p.thinned);
		expect(inside(p, box)).toBe(true);
		expect(overlaps(p)).toBe(0);
	});

	it("chooses the largest mark that fits, up to 8px, and says how tall it came out", () => {
		const few = made("2024-01-01", "2024-01-31", () => 1);
		const big = layout(few, WIDE, { name: "weekdays" }, M);
		expect(big.size).toBe(8);
		expect(big.height).toBeLessThan(WIDE.height);
		const short = layout(twoYears, { width: WIDE.width, height: 300 }, { name: "months" }, M);
		const tall = layout(twoYears, { width: WIDE.width, height: 900 }, { name: "months" }, M);
		expect(short.height).toBeLessThanOrEqual(300);
		expect(short.size).toBe(5);
		expect(tall.size).toBe(8);
		expect(tall.height).toBeLessThan(900);
	});
});

describe("weekdays, months and groups", () => {
	it("weekdays: Sunday's column left of Monday's, stacked up from one baseline", () => {
		const p = layout(twoYears, WIDE, { name: "weekdays" }, M);
		const mon = pos(p, indexOf(twoYears, "2024-01-01-0"));
		const sun = pos(p, indexOf(twoYears, "2024-01-07-0"));
		const nextMon = pos(p, indexOf(twoYears, "2024-01-08-0"));
		expect(sun.x).toBeLessThan(mon.x);
		expect(nextMon.y).toBeLessThanOrEqual(mon.y);
		expect(p.labels.filter((l) => l.kind === "column").map((l) => l.text)).toEqual([
			"SUN",
			"MON",
			"TUE",
			"WED",
			"THU",
			"FRI",
			"SAT",
		]);
	});

	it("months: one stack a month, a row a year, the missing year labelled", () => {
		const p = layout(twoYears, WIDE, { name: "months" }, M);
		const jan = pos(p, indexOf(twoYears, "2024-01-01-0"));
		const feb = pos(p, indexOf(twoYears, "2024-02-01-0"));
		const jan26 = pos(p, indexOf(twoYears, "2026-01-01-0"));
		expect(feb.x).toBeCloseTo(jan.x + WIDE.width / 12, 5);
		expect(jan26.x).toBe(jan.x);
		expect(jan26.y).toBeGreaterThan(jan.y);
		expect(p.labels.some((l) => l.kind === "absent" && l.text === "2025 not published")).toBe(true);
		expect(p.bands).toHaveLength(1);
	});

	it("months: each year's label sits just above its own tallest stack, with each month's total", () => {
		const p = layout(twoYears, WIDE, { name: "months" }, M);
		const years = p.labels.filter((l) => l.kind === "year");
		const counts = p.labels.filter((l) => l.kind === "count");
		expect(counts).toHaveLength(18);
		const jan24 = twoYears.filter((r) => r.date.startsWith("2024-01")).length;
		expect(counts[0]?.text).toBe(String(jan24));
		for (const [year, prefix] of [
			[years[0], "2024"],
			[years[1], "2026"],
		] as const) {
			const ys = twoYears.flatMap((r, i) => (r.date.startsWith(prefix) ? [pos(p, i).y] : []));
			const gap = Math.min(...ys) - (year?.y ?? 0);
			expect(gap).toBeGreaterThan(0);
			expect(gap).toBeLessThanOrEqual(2.5 * M.lineHeight);
		}
	});

	it("months: the month the reports stop in has a hatched cap and says how far it runs", () => {
		const rows = made("2026-10-01", "2026-12-15", () => 3);
		const p = layout(rows, WIDE, { name: "months" }, M);
		const note = p.labels.find((l) => l.kind === "partial");
		expect(note?.text).toBe("through 15 December");
		expect(p.bands).toHaveLength(1);
		const cap = p.bands[0] as { x: number; y: number; width: number; height: number };
		const dec = rows.flatMap((r, i) => (r.date.startsWith("2026-12") ? [pos(p, i)] : []));
		expect(cap.x).toBeCloseTo(Math.min(...dec.map((m) => m.x)), 5);
		expect(cap.y + cap.height).toBeLessThanOrEqual(Math.min(...dec.map((m) => m.y)));
		const whole = layout(
			made("2026-10-01", "2026-11-30", () => 3),
			WIDE,
			{ name: "months" },
			M,
		);
		expect(whole.bands).toHaveLength(0);
		expect(whole.labels.some((l) => l.kind === "partial")).toBe(false);
	});

	it("groups: the fixed order, as columns when the names fit and as bands when not", () => {
		const wide = layout(twoYears, { width: 1800, height: 900 }, { name: "groups" }, M);
		const service = twoYears.findIndex((r) => r.group === "service");
		const traffic = twoYears.findIndex((r) => r.group === "traffic");
		expect(pos(wide, service).x).toBeLessThan(pos(wide, traffic).x);
		const narrow = layout(twoYears, { width: 342, height: 1400 }, { name: "groups" }, M);
		expect(pos(narrow, service).y).toBeLessThan(pos(narrow, traffic).y);
		const names = narrow.labels.filter((l) => l.kind === "column").map((l) => l.text);
		expect(names[0]).toBe("SERVICE AND ASSISTANCE");
		expect(names).toHaveLength(7);
	});
});

describe("split", () => {
	const spec: LayoutSpec = {
		name: "split",
		inner: "months",
		a: { label: "First half of 2024", includes: (r) => r.date < "2024-07-01" },
		b: { label: "2026", includes: (r) => r.date.startsWith("2026") },
	};

	it("sets the two periods side by side and leaves the rest without a mark", () => {
		const p = layout(twoYears, WIDE, spec, M);
		const inA = pos(p, indexOf(twoYears, "2024-03-01-0"));
		const inB = pos(p, indexOf(twoYears, "2026-03-01-0"));
		const neither = pos(p, indexOf(twoYears, "2024-09-01-0"));
		expect(inA.x).toBeLessThan(WIDE.width / 2);
		expect(inB.x).toBeGreaterThan(WIDE.width / 2);
		expect(neither.x).toBeNaN();
		expect(p.labels.filter((l) => l.kind === "year").map((l) => l.text)).toEqual(["2024"]);
		expect(p.labels.filter((l) => l.kind === "period").map((l) => l.text)).toEqual([
			"First half of 2024",
			"2026",
		]);
	});

	it("stacks them on a phone, with one mark size for both", () => {
		const p = layout(twoYears, { width: 342, height: 1400 }, spec, M);
		const inA = pos(p, indexOf(twoYears, "2024-03-01-0"));
		const inB = pos(p, indexOf(twoYears, "2026-03-01-0"));
		expect(inB.y).toBeGreaterThan(inA.y);
		expect(overlaps(p)).toBe(0);
	});
});
