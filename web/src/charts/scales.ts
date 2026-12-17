import { nice, ticks } from "d3-array";
import { dayAndMonth, formatMonth, formatNumber } from "../lib/format";

export type Tick = { index: number; label: string };

// The width of one character of the mono face at the small size, in px (0.6em of 12px).
const CHAR_WIDTH = 7.2;
const LABEL_GAP = 44;

export function textWidth(text: string): number {
	return text.length * CHAR_WIDTH;
}

export function textFits(text: string, width: number, padding = 8): boolean {
	return textWidth(text) + padding <= width;
}

// Maps a value in `domain` to the same place in `range`, in a straight line.
export function linear(
	domain: readonly [number, number],
	range: readonly [number, number],
): (value: number) => number {
	const [d0, d1] = domain;
	const [r0, r1] = range;
	const span = d1 - d0;
	return (value) => (span === 0 ? r0 : r0 + ((value - d0) / span) * (r1 - r0));
}

// Whole-number gridline values from zero; few of them, at round steps.
export function valueTicks(max: number, count = 4): number[] {
	const [start, stop] = nice(0, Math.max(max, 1), count);
	return ticks(start, stop, count).filter((t) => Number.isInteger(t));
}

export function formatTick(value: number, top: number): string {
	if (top >= 10000) return value === 0 ? "0" : `${formatNumber(value / 1000)}K`;
	return formatNumber(value);
}

const monthPart = (month: string) => Number(month.slice(5, 7));

export type MonthTick = Tick & { anchor: "start" | "middle" | "end" };

// The clear space kept between two axis labels, in px.
const TICK_GAP = 8;

// Years on a narrow chart, then quarters, then every month as the space per month grows. Points
// sit `plotWidth / (count - 1)` apart from 0 (a single point in the middle). A label starts at its
// point where centring it would run past the start, and ends there where it would run past the end.
// No two labels come within TICK_GAP: a month label that would is dropped, and a year label that
// would takes the place of the labels before it, so the months after it never read as the year before.
export function monthTicks(months: readonly string[], plotWidth: number): MonthTick[] {
	const first = months[0];
	if (first === undefined) return [];
	const n = months.length;
	const perMonth = plotWidth / n;
	const step = n > 1 ? plotWidth / (n - 1) : 0;
	const yearStep = Math.max(1, Math.ceil(LABEL_GAP / (perMonth * 12)));
	const monthStep = perMonth >= 36 ? 1 : perMonth >= 18 ? 3 : 0;
	const firstYear = Number(first.slice(0, 4));

	const placed: { tick: MonthTick; left: number; right: number }[] = [];
	months.forEach((month, index) => {
		const mm = monthPart(month);
		const year = Number(month.slice(0, 4));
		const isYear = index === 0 || mm === 1;
		let label: string | null = null;
		if (index === 0) label = String(firstYear);
		else if (mm === 1) {
			if ((year - firstYear) % yearStep === 0) label = String(year);
		} else if (monthStep > 0 && (mm - 1) % monthStep === 0) {
			label = formatMonth(month).slice(0, 3);
		}
		if (label === null) return;
		const x = n > 1 ? index * step : plotWidth / 2;
		const width = textWidth(label);
		const anchor = x - width / 2 < 0 ? "start" : x + width / 2 > plotWidth ? "end" : "middle";
		const left = anchor === "start" ? x : anchor === "end" ? x - width : x - width / 2;
		const clashes = () => {
			const last = placed[placed.length - 1];
			return last !== undefined && left < last.right + TICK_GAP;
		};
		if (clashes()) {
			if (!isYear) return;
			while (clashes()) placed.pop();
		}
		placed.push({ tick: { index, label, anchor }, left, right: left + width });
	});
	return placed.map((p) => p.tick);
}

// Labels for a row of columns, at least LABEL_GAP/2 px apart: every one, or the first and each multiple of a step.
export function columnTicks(labels: readonly string[], band: number): Tick[] {
	const step = [1, 2, 5, 10].find((s) => s * band >= LABEL_GAP / 2) ?? 10;
	return labels.flatMap((label, index) =>
		step === 1 || index === 0 || (index + 1) % step === 0 ? [{ index, label }] : [],
	);
}

// Index runs of consecutive values that are present. A null splits a run; it is never zero.
export function runs(values: readonly (number | null)[]): number[][] {
	const out: number[][] = [];
	let current: number[] = [];
	values.forEach((value, index) => {
		if (value === null) {
			if (current.length > 0) out.push(current);
			current = [];
		} else current.push(index);
	});
	if (current.length > 0) out.push(current);
	return out;
}

function monthRange(from: string, to: string): string {
	if (from === to) return formatMonth(from);
	if (from.slice(0, 4) === to.slice(0, 4)) {
		return `${formatMonth(from).split(" ")[0]} to ${formatMonth(to)}`;
	}
	return `${formatMonth(from)} to ${formatMonth(to)}`;
}

export function gapNote(points: readonly { month: string; count: number | null }[]): string | null {
	const ranges: string[] = [];
	let start: string | null = null;
	points.forEach((point, index) => {
		if (point.count === null && start === null) start = point.month;
		const next = points[index + 1];
		if (start !== null && point.count === null && (next === undefined || next.count !== null)) {
			ranges.push(monthRange(start, point.month));
			start = null;
		}
	});
	if (ranges.length === 0) return null;
	const list =
		ranges.length === 1
			? ranges[0]
			: `${ranges.slice(0, -1).join(", ")} and ${ranges[ranges.length - 1]}`;
	return `No published report covers ${list}, so the line has a gap there.`;
}

// "2026-12-15" -> "through 15 December"
export function throughLabel(date: string): string {
	return `through ${dayAndMonth(date)}`;
}

export type Point = { x: number; y: number };
export type Box = { left: number; right: number; top: number; bottom: number };
export type LabelSpot = { x: number; y: number; anchor: "end" | "middle" };

// How far small text reaches above and below its baseline, and the clear space kept around it.
const ASCENT = 11;
const DESCENT = 4;
const CLEAR = 4;

function crosses(a: Point, b: Point, box: Box): boolean {
	const fromX = Math.max(box.left, Math.min(a.x, b.x));
	const toX = Math.min(box.right, Math.max(a.x, b.x));
	if (fromX > toX) return false;
	const ys =
		a.x === b.x
			? [a.y, b.y]
			: [fromX, toX].map((x) => a.y + ((x - a.x) * (b.y - a.y)) / (b.x - a.x));
	return Math.max(...ys) >= box.top && Math.min(...ys) <= box.bottom;
}

// Where a label for `point` can sit: left of it below, left of it above, then centred below or
// above, the first whose box stays inside `area` and crosses no segment of `line` (null marks a
// gap). Null when there is no such place, and the label is left out.
export function labelSpot(
	point: Point,
	line: readonly (Point | null)[],
	text: string,
	area: Box,
): LabelSpot | null {
	const width = textWidth(text);
	const below = point.y + 20;
	const above = point.y - 12;
	const candidates: LabelSpot[] = [
		{ x: point.x - 8, y: below, anchor: "end" },
		{ x: point.x - 8, y: above, anchor: "end" },
		{ x: point.x, y: below, anchor: "middle" },
		{ x: point.x, y: above, anchor: "middle" },
	];
	return (
		candidates.find((spot) => {
			const start = spot.anchor === "end" ? spot.x - width : spot.x - width / 2;
			const box = {
				left: start - CLEAR,
				right: start + width + CLEAR,
				top: spot.y - ASCENT - CLEAR,
				bottom: spot.y + DESCENT + CLEAR,
			};
			const inside =
				box.left >= area.left &&
				box.right <= area.right &&
				box.top >= area.top &&
				box.bottom <= area.bottom;
			if (!inside) return false;
			return !line.some((a, i) => {
				const b = line[i + 1];
				return a != null && b != null && crosses(a, b, box);
			});
		}) ?? null
	);
}

export type Segment = { index: number; x: number; width: number };

// Lays parts end to end across `width` with a fixed gap between them. A part at zero draws nothing.
export function segmentLayout(values: readonly number[], width: number, gap = 2): Segment[] {
	const shown = values.flatMap((value, index) => (value > 0 ? [{ index, value }] : []));
	const total = shown.reduce((sum, s) => sum + s.value, 0);
	if (total === 0) return [];
	const room = Math.max(0, width - gap * (shown.length - 1));
	let x = 0;
	return shown.map(({ index, value }) => {
		const segment = { index, x, width: (room * value) / total };
		x += segment.width + gap;
		return segment;
	});
}
