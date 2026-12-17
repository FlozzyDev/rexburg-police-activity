import type { MonthCount } from "../../../src/api/types";
import { dayNumber } from "../ledger/dates";
import type { DataRange } from "./explore";
import { addDays, addMonths, clampDate, dateOfDay, type Period } from "./periods";

// Days from the first report to the last, laid across a plot: each day is a slot of equal width.
export type Scale = { first: number; days: number; left: number; width: number };

export function scaleFor(range: DataRange, left: number, width: number): Scale {
	const first = dayNumber(range.first);
	return { first, days: dayNumber(range.last) - first + 1, left, width };
}

// The left edge of a day's slot.
export function xOf(s: Scale, date: string): number {
	return s.left + ((dayNumber(date) - s.first) * s.width) / s.days;
}

// The day whose slot holds x, kept inside the span.
export function dateAt(s: Scale, x: number): string {
	const i = Math.floor(((x - s.left) * s.days) / s.width);
	return dateOfDay(s.first + Math.min(s.days - 1, Math.max(0, i)));
}

const lastOf = (s: Scale) => dateOfDay(s.first + s.days - 1);

// A drag across the plot, from where it started to where it is.
export function dragged(s: Scale, x0: number, x1: number): Period {
	const a = dateAt(s, x0);
	const b = dateAt(s, x1);
	return a <= b ? { from: a, to: b } : { from: b, to: a };
}

// The selection carried by whole days, its length kept, stopped at the ends of the span.
export function moved(s: Scale, p: Period, days: number): Period {
	const first = dateOfDay(s.first);
	const last = lastOf(s);
	const length = dayNumber(p.to) - dayNumber(p.from);
	let from = addDays(p.from, days);
	if (from < first) from = first;
	if (addDays(from, length) > last) from = addDays(last, -length);
	return { from, to: addDays(from, length) };
}

// One edge put on a day; it stops at the other edge rather than crossing it.
export function resized(p: Period, edge: "from" | "to", date: string): Period {
	return edge === "from"
		? { from: date > p.to ? p.to : date, to: p.to }
		: { from: p.from, to: date < p.from ? p.from : date };
}

// A slider's keys: arrows a day, Page Up and Page Down a month, Home and End the ends.
export function stepped(date: string, key: string, min: string, max: string): string | null {
	const next: Record<string, () => string> = {
		ArrowLeft: () => addDays(date, -1),
		ArrowDown: () => addDays(date, -1),
		ArrowRight: () => addDays(date, 1),
		ArrowUp: () => addDays(date, 1),
		PageDown: () => addMonths(date, -1),
		PageUp: () => addMonths(date, 1),
		Home: () => min,
		End: () => max,
	};
	const step = next[key];
	return step ? clampDate(step(), min, max) : null;
}

// What a pointer press starts: a handle within `reach` px of an edge, the selection inside it,
// or a new selection anywhere else.
export function grabbed(
	s: Scale,
	p: Period,
	x: number,
	reach: number,
): "from" | "to" | "move" | "new" {
	const left = xOf(s, p.from);
	const right = xOf(s, addDays(p.to, 1));
	if (Math.abs(x - right) <= reach) return "to";
	if (Math.abs(x - left) <= reach) return "from";
	if (x > left && x < right) return "move";
	return "new";
}

// One column of the timeline; count is null where no report was published.
export type Bucket = { from: string; to: string; count: number | null };

// Weeks counted from the first report; the last week may be short.
export function weekBuckets(
	range: DataRange,
	dates: readonly string[],
	published: readonly string[],
): Bucket[] {
	const first = dayNumber(range.first);
	const last = dayNumber(range.last);
	const counts = new Array<number>(Math.floor((last - first) / 7) + 1).fill(0);
	for (const d of dates) {
		const i = Math.floor((dayNumber(d) - first) / 7);
		if (i >= 0 && i < counts.length) counts[i] = (counts[i] ?? 0) + 1;
	}
	return counts.map((count, i) => {
		const from = dateOfDay(first + 7 * i);
		const to = dateOfDay(Math.min(last, first + 7 * i + 6));
		const open = published.includes(from.slice(0, 4)) || published.includes(to.slice(0, 4));
		return { from, to, count: open ? count : null };
	});
}

// Calendar months from the first report's to the last's, from the counts the site already has.
export function monthBuckets(
	range: DataRange,
	months: readonly MonthCount[],
	published: readonly string[],
): Bucket[] {
	const counts = new Map(months.map((m) => [m.month, m.count]));
	const out: Bucket[] = [];
	for (
		let start = `${range.first.slice(0, 7)}-01`;
		start <= range.last;
		start = addMonths(start, 1)
	) {
		const month = start.slice(0, 7);
		const end = addDays(addMonths(start, 1), -1);
		out.push({
			from: clampDate(start, range.first, range.last),
			to: clampDate(end, range.first, range.last),
			count: published.includes(month.slice(0, 4)) ? (counts.get(month) ?? 0) : null,
		});
	}
	return out;
}

// Each run of columns with nothing published, as one period.
export function unpublishedRuns(buckets: readonly Bucket[]): Period[] {
	const out: Period[] = [];
	for (const b of buckets) {
		if (b.count !== null) continue;
		const run = out.at(-1);
		if (run && addDays(run.to, 1) === b.from) run.to = b.to;
		else out.push({ from: b.from, to: b.to });
	}
	return out;
}
