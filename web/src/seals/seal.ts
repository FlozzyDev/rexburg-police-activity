import { lastDay } from "../../../src/api/filters";
import { WEEKDAYS } from "../charts/items";
import { dayNumber, weekdayOf } from "../ledger/dates";
import { MONTHS } from "../lib/format";

// Reports of one classification by calendar month (January first) and weekday (Sunday first).
export type Tally = { count: number; byMonth: number[]; byWeekday: number[] };

// Days the published reports cover, by calendar month and weekday, pooled across years.
export type Coverage = { byMonth: number[]; byWeekday: number[] };

// Reports per covered day, as shares that sum to 1 (or all 0 when there is nothing).
export type Shares = { byMonth: number[]; byWeekday: number[] };

export const RARE = 12;

// The seal is drawn in a square of this side; the largest classification fills it.
export const SIDE = 100;
const CENTRE = SIDE / 2;
const LARGEST = 48;
// The radius runs from this share of the largest up, so a classification with few reports still
// shows and every count above the floor still reads as bigger.
const FLOOR = 0.2;
const RARE_RADIUS = 6;

export type Petal = { month: number; share: number; path: string };
export type Tick = {
	weekday: number;
	share: number;
	x1: number;
	y1: number;
	x2: number;
	y2: number;
};

export type SealGeometry =
	| { kind: "rare"; radius: number }
	| { kind: "seal"; radius: number; ring: number; petals: Petal[]; ticks: Tick[] };

function zeros(n: number): number[] {
	return Array.from({ length: n }, () => 0);
}

function monthIndex(date: string): number {
	return Number(date.slice(5, 7)) - 1;
}

export function tallyByClassification(
	reports: readonly { date: string; classification: string }[],
): Map<string, Tally> {
	const out = new Map<string, Tally>();
	for (const r of reports) {
		let t = out.get(r.classification);
		if (!t) {
			t = { count: 0, byMonth: zeros(12), byWeekday: zeros(7) };
			out.set(r.classification, t);
		}
		t.count += 1;
		t.byMonth[monthIndex(r.date)] = (t.byMonth[monthIndex(r.date)] ?? 0) + 1;
		const weekday = weekdayOf(dayNumber(r.date));
		t.byWeekday[weekday] = (t.byWeekday[weekday] ?? 0) + 1;
	}
	return out;
}

// Every day of each month that has reports, except that the first month starts on the first
// report's date and the last month ends on the last report's date: a partial month counts only
// the days published, and an unpublished month counts none.
export function coverage(months: readonly string[], firstDate: string, lastDate: string): Coverage {
	const byMonth = zeros(12);
	const byWeekday = zeros(7);
	for (const month of months) {
		const start = month === firstDate.slice(0, 7) ? firstDate : `${month}-01`;
		const end = month === lastDate.slice(0, 7) ? lastDate : lastDay(month);
		const index = monthIndex(start);
		for (let day = dayNumber(start); day <= dayNumber(end); day++) {
			byMonth[index] = (byMonth[index] ?? 0) + 1;
			const weekday = weekdayOf(day);
			byWeekday[weekday] = (byWeekday[weekday] ?? 0) + 1;
		}
	}
	return { byMonth, byWeekday };
}

function perDay(counts: readonly number[], days: readonly number[]): number[] {
	const rates = counts.map((n, i) => {
		const d = days[i] ?? 0;
		return d > 0 ? n / d : 0;
	});
	const sum = rates.reduce((a, b) => a + b, 0);
	return rates.map((r) => (sum > 0 ? r / sum : 0));
}

export function shares(tally: Tally, cover: Coverage): Shares {
	return {
		byMonth: perDay(tally.byMonth, cover.byMonth),
		byWeekday: perDay(tally.byWeekday, cover.byWeekday),
	};
}

function round(n: number): number {
	return Math.round(n * 100) / 100;
}

// Clockwise from the top.
function point(radius: number, angle: number): [number, number] {
	return [round(CENTRE + radius * Math.sin(angle)), round(CENTRE - radius * Math.cos(angle))];
}

function sector(inner: number, outer: number, from: number, to: number): string {
	const [ax, ay] = point(inner, from);
	const [bx, by] = point(outer, from);
	const [cx, cy] = point(outer, to);
	const [dx, dy] = point(inner, to);
	const o = round(outer);
	const i = round(inner);
	return `M${ax} ${ay}L${bx} ${by}A${o} ${o} 0 0 1 ${cx} ${cy}L${dx} ${dy}A${i} ${i} 0 0 0 ${ax} ${ay}Z`;
}

// Twelve petals, January at the top and clockwise, each as long as its month's share relative to
// the classification's busiest month; a ring of seven ticks, Sunday at the top, the same way for
// weekdays; and an overall radius on a square-root scale of the count against the largest
// classification's. Without shares (the reports not yet loaded) only the ring is drawn.
export function sealGeometry(count: number, largest: number, s: Shares | null): SealGeometry {
	if (count < RARE) return { kind: "rare", radius: RARE_RADIUS };
	const radius = LARGEST * (FLOOR + (1 - FLOOR) * Math.sqrt(count / Math.max(count, largest)));
	const core = radius * 0.16;
	const reach = radius * 0.78;
	const ring = radius * 0.86;
	if (!s) return { kind: "seal", radius, ring: round(ring), petals: [], ticks: [] };

	const slot = (2 * Math.PI) / 12;
	const half = slot * 0.36;
	const topMonth = Math.max(...s.byMonth);
	const petals: Petal[] = [];
	s.byMonth.forEach((share, month) => {
		if (share <= 0 || topMonth <= 0) return;
		const outer = core + (reach - core) * (share / topMonth);
		const mid = month * slot;
		petals.push({ month, share, path: sector(core, outer, mid - half, mid + half) });
	});

	const topDay = Math.max(...s.byWeekday);
	const ticks: Tick[] = s.byWeekday.map((share, weekday) => {
		const angle = (weekday * 2 * Math.PI) / 7;
		const length = radius * (0.03 + 0.11 * (topDay > 0 ? share / topDay : 0));
		const [x1, y1] = point(ring, angle);
		const [x2, y2] = point(ring + length, angle);
		return { weekday, share, x1, y1, x2, y2 };
	});

	return { kind: "seal", radius, ring: round(ring), petals, ticks };
}

// The months named as busiest: the one or two with the largest share, never a month without
// reports, and never one picked out of a tie.
function busiestMonths(byMonth: readonly number[]): number[] {
	const sorted = [...byMonth].filter((v) => v > 0).sort((a, b) => b - a);
	const [top = 0, next = 0, third = 0] = sorted;
	if (top === 0) return [];
	const indexes = (value: number) => byMonth.flatMap((v, i) => (v === value ? [i] : []));
	const atTop = indexes(top);
	if (atTop.length > 2) return [];
	if (atTop.length === 2 || next === 0) return atTop;
	return next > third ? [...atTop, ...indexes(next)].sort((a, b) => a - b) : atTop;
}

// "Most common in March and October; fewest on Sundays." A clause the shares cannot support is
// left out: no month is named from a tie, and no weekday when the quietest is tied.
export function sealDescription(s: Shares): string {
	const months = busiestMonths(s.byMonth).map((m) => MONTHS[m]);
	const lowest = Math.min(...s.byWeekday);
	const quietest = s.byWeekday.flatMap((v, i) => (v === lowest ? [i] : []));
	const parts: string[] = [];
	if (months.length > 0) parts.push(`Most common in ${months.join(" and ")}`);
	if (quietest.length === 1) parts.push(`fewest on ${WEEKDAYS[quietest[0] ?? 0]}s`);
	if (parts.length === 0) return "Spread across the year and the week with no clear peak.";
	const text = parts.join("; ");
	return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}
