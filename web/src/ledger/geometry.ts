import type { ReportRow } from "../../../src/api/types";

export type Box = { width: number; height: number };
// The label face, measured by the caller: line height and the advance of one mono character.
export type Metrics = { lineHeight: number; charWidth: number };
export type LabelKind =
	"year" | "month" | "weekday" | "column" | "count" | "absent" | "period" | "partial";
// x is where the text is anchored by `align`; y is its vertical middle.
export type Label = {
	text: string;
	x: number;
	y: number;
	kind: LabelKind;
	align: "start" | "middle" | "end";
};
export type Period = { label: string; includes: (report: ReportRow) => boolean };
export type Inner = "wall" | "months";
export type LayoutSpec =
	// `fill` lets the calendar grow past 8px marks and reshape its cells to fill a tall box.
	| { name: "wall"; fill?: boolean }
	| { name: "weekdays" }
	| { name: "months" }
	| { name: "groups" }
	| { name: "split"; inner: Inner; a: Period; b: Period };
export type LayoutName = LayoutSpec["name"];

// An area drawn as a hatched band: a span of time with no reports published.
export type Rect = { x: number; y: number; width: number; height: number };
// A day's square on the calendar, with the day number its reports are stacked in.
export type Cell = Rect & { day: number };

export type Placed = {
	// x, y of each mark's top left corner, in the reports' order; NaN for a report with no mark.
	positions: Float32Array;
	// Each mark's side; smaller than `size` only on a day too busy for its calendar cell.
	sizes: Float32Array;
	labels: Label[];
	bands: Rect[];
	// Each day's cell, where the arrangement is a calendar; empty otherwise.
	cells: Cell[];
	size: number;
	// One mark stands for this many reports or fewer: a day or stack keeps every nth report.
	thinned: number;
	// Days so busy their squeezed marks would be under 1px, thinned further to stay visible.
	thinnedDays: number;
	// Reports with a mark.
	marks: number;
	height: number;
};

export const SIZES = [8, 7, 6, 5, 4, 3, 2];
export const CELL_GAP = 2;
export const SLOT_GAP = 6;
export const SPLIT_GUTTER = 24;
export const SPLIT_SIDE_BY_SIDE = 640;
export const MONTHS = [
	"JAN",
	"FEB",
	"MAR",
	"APR",
	"MAY",
	"JUN",
	"JUL",
	"AUG",
	"SEP",
	"OCT",
	"NOV",
	"DEC",
];
export const WEEKDAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

// For a calendar: whether a year runs on more than one row, and how many marks a cell is across.
export type Plan = {
	height: number;
	wraps?: boolean;
	across?: number;
	place: (ox: number, oy: number) => Label[];
};
// A calendar can be asked for cells `across` marks wide and for the height to stretch to.
export type Shape = { across?: number; fillTo?: number };
export type Planner = {
	maxBucket: number;
	plan: (size: number, n: number, shape?: Shape) => Plan;
};
export type Ctx = {
	reports: readonly ReportRow[];
	days: Int32Array;
	m: Metrics;
	out: Float32Array;
	sizes: Float32Array;
	bands: Rect[];
	cells: Cell[];
	thinnedDays: number;
};

export const pitchOf = (size: number) => size + Math.max(1, Math.round(size / 4));
export const shown = (k: number, n: number) => Math.ceil(k / n);
export const textWidth = (m: Metrics, text: string) => text.length * m.charWidth;
export const yearOf = (ctx: Ctx, i: number) => Number(ctx.reports[i]?.date.slice(0, 4));

export function at<T>(list: readonly T[], i: number): T {
	return list[i] as T;
}

export function bucketsBy(
	indices: readonly number[],
	key: (i: number) => number,
): Map<number, number[]> {
	const out = new Map<number, number[]>();
	for (const i of indices) {
		const k = key(i);
		const list = out.get(k);
		if (list) list.push(i);
		else out.set(k, [i]);
	}
	return out;
}

export function largest(buckets: Iterable<number[]>): number {
	let max = 1;
	for (const b of buckets) max = Math.max(max, b.length);
	return max;
}

// Every year from the first to the last that has reports, with the ones in between that have none.
export function yearSpan(
	ctx: Ctx,
	indices: readonly number[],
): { year: number; present: boolean }[] {
	if (indices.length === 0) return [];
	const present = new Set(indices.map((i) => yearOf(ctx, i)));
	const first = Math.min(...present);
	const last = Math.max(...present);
	const out = [];
	for (let y = first; y <= last; y++) out.push({ year: y, present: present.has(y) });
	return out;
}

export const absentHeight = (m: Metrics) => 2.5 * m.lineHeight;

// A year with no reports: a hatched band across the width with its label on it.
export function absent(ctx: Ctx, year: number, x: number, y: number, width: number): Label {
	const L = ctx.m.lineHeight;
	ctx.bands.push({ x, y: y + L / 4, width, height: absentHeight(ctx.m) - L / 2 });
	const text = `${year} not published`;
	return {
		text,
		x: x + ctx.m.charWidth,
		y: y + absentHeight(ctx.m) / 2,
		kind: "absent",
		align: "start",
	};
}

function put(ctx: Ctx, i: number, x: number, y: number, size: number) {
	ctx.out[2 * i] = x;
	ctx.out[2 * i + 1] = y;
	ctx.sizes[i] = size;
}

// Fills a block top down, `perRow` marks a row, keeping one report in every n.
export function fillDown(
	ctx: Ctx,
	items: readonly number[],
	x: number,
	y: number,
	perRow: number,
	size: number,
	n: number,
	pitch = pitchOf(size),
) {
	for (let j = 0; j < items.length; j += n) {
		const r = j / n;
		put(ctx, at(items, j), x + (r % perRow) * pitch, y + Math.floor(r / perRow) * pitch, size);
	}
}

// Stacks upward from a baseline.
export function fillUp(
	ctx: Ctx,
	items: readonly number[],
	x: number,
	base: number,
	perRow: number,
	size: number,
	n: number,
) {
	const p = pitchOf(size);
	for (let j = 0; j < items.length; j += n) {
		const r = j / n;
		put(ctx, at(items, j), x + (r % perRow) * p, base - (Math.floor(r / perRow) + 1) * p, size);
	}
}

// Drops labels that would run into the one before them on the same line.
export function spaced(m: Metrics, labels: Label[]): Label[] {
	const out: Label[] = [];
	let right = Number.NEGATIVE_INFINITY;
	for (const l of labels) {
		const w = textWidth(m, l.text);
		const left = l.align === "start" ? l.x : l.align === "middle" ? l.x - w / 2 : l.x - w;
		if (left < right + m.charWidth) continue;
		out.push(l);
		right = left + w;
	}
	return out;
}
