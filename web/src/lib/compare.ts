import { lastDay } from "../../../src/api/filters";
import type { ReportRow } from "../../../src/api/types";
import { dayNumber, weekdayOf } from "../ledger/dates";
import { type DataRange, spanWords } from "./explore";
import { formatDate, formatMonth, formatNumber, reports } from "./format";
import { GROUPS } from "./groups";
import { addDays, addMonths, clampDate, dayCount, type Period } from "./periods";

// What the data can say about a period: the days it covers and what was left out.
export type Covered = Period & { days: number; notes: string[] };

// A percentage is given only when the smaller figure is at least this many reports.
export const PERCENT_MIN = 20;
// A classification is listed among the changes only with this many reports in either period.
export const CHANGE_MIN = 5;

function yearsIn(from: string, to: string): string[] {
	const out: string[] = [];
	for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++) out.push(String(y));
	return out;
}

const plural = (years: readonly string[]) => years.join(" and ");

// The period cut to the reports' first and last dates, and to whole published years at its ends.
// A year inside it with no reports is left out of its day count. Null when nothing is covered.
export function covered(
	period: Period,
	range: DataRange,
	published: readonly string[],
): Covered | null {
	let from = clampDate(period.from, range.first, range.last);
	let to = clampDate(period.to, range.first, range.last);
	if (period.to < range.first || period.from > range.last) return null;
	while (from <= to && !published.includes(from.slice(0, 4)))
		from = `${Number(from.slice(0, 4)) + 1}-01-01`;
	while (from <= to && !published.includes(to.slice(0, 4)))
		to = `${Number(to.slice(0, 4)) - 1}-12-31`;
	if (from > to) return null;

	const gaps = yearsIn(from, to).filter((y) => !published.includes(y));
	let days = dayCount({ from, to });
	for (const y of gaps) days -= dayCount({ from: `${y}-01-01`, to: `${y}-12-31` });

	const notes: string[] = [];
	const unpublishedStart = yearsIn(period.from, from).filter(
		(y) => y < from.slice(0, 4) && !published.includes(y) && `${y}-12-31` >= range.first,
	);
	const unpublishedEnd = yearsIn(to, period.to).filter(
		(y) => y > to.slice(0, 4) && !published.includes(y) && `${y}-01-01` <= range.last,
	);
	if (from > period.from) {
		notes.push(
			unpublishedStart.length > 0
				? `Counted from ${formatDate(from)}: no reports were published for ${plural(unpublishedStart)}.`
				: `Counted from ${formatDate(from)}, the first report.`,
		);
	}
	if (to < period.to) {
		notes.push(
			unpublishedEnd.length > 0
				? `Counted to ${formatDate(to)}: no reports were published for ${plural(unpublishedEnd)}.`
				: `Counted to ${formatDate(to)}, the latest report.`,
		);
	}
	if (gaps.length > 0) notes.push(`${plural(gaps)} is left out: no reports were published for it.`);
	return { from, to, days, notes };
}

// Why a period cannot be compared, or null when it can.
export function unavailable(
	period: Period,
	range: DataRange,
	published: readonly string[],
): string | null {
	if (covered(period, range, published)) return null;
	if (period.to < range.first) return `Before the first report, ${formatDate(range.first)}.`;
	if (period.from > range.last) return `After the latest report, ${formatDate(range.last)}.`;
	const years = yearsIn(period.from, period.to).filter((y) => !published.includes(y));
	return `No reports were published for ${plural(years)}.`;
}

// "November 2026", "2024", or the two dates.
export function periodName(period: Period): string {
	const { from, to } = period;
	if (from.endsWith("-01-01") && to === `${from.slice(0, 4)}-12-31`) return from.slice(0, 4);
	if (from.endsWith("-01") && to === lastDay(from.slice(0, 7)))
		return formatMonth(from.slice(0, 7));
	return spanWords(from, to);
}

export function periodPhrase(period: Period): string {
	const name = periodName(period);
	if (period.from === period.to) return `on ${name}`;
	return name.includes(" to ") ? `from ${name}` : `in ${name}`;
}

export type CompareOption = { id: string; label: string; period: Period; reason: string | null };

// Period B's presets, from period A as the data covers it.
export function compareOptions(
	a: Period,
	range: DataRange,
	published: readonly string[],
): CompareOption[] {
	const length = dayCount(a);
	const shifted = (years: number): Period => ({
		from: addMonths(a.from, -12 * years),
		to: addMonths(a.to, -12 * years),
	});
	const option = (id: string, label: string, period: Period): CompareOption => ({
		id,
		label,
		period,
		reason: unavailable(period, range, published),
	});
	const before = option("before", "The period before", {
		from: addDays(a.from, -length),
		to: addDays(a.from, -1),
	});
	const year = option("year", "A year earlier", shifted(1));
	const out = [before, year];
	// Two years back is offered when the year between has no reports for this period.
	const one = covered(year.period, range, published);
	const two = covered(shifted(2), range, published);
	if (two && (!one || one.days < dayCount(year.period)) && two.days > (one?.days ?? 0))
		out.push(option("year2", "Two years earlier", shifted(2)));
	return out;
}

// The option a new comparison starts from: the one the data covers most; on a tie the same
// season in an earlier year, then the period before.
export function startingOption(
	options: readonly CompareOption[],
	range: DataRange,
	published: readonly string[],
): CompareOption | null {
	let best: CompareOption | null = null;
	let bestDays = 0;
	const order = [
		...options.filter((o) => o.id !== "before"),
		...options.filter((o) => o.id === "before"),
	];
	for (const o of order) {
		const days = covered(o.period, range, published)?.days ?? 0;
		if (days > bestDays) {
			best = o;
			bestDays = days;
		}
	}
	return best;
}

// `phrase` names the period inside a sentence: "in 2024", "from 1 to 10 January 2026".
export type Side = { phrase: string; count: number; days: number };

const perDay = (s: Pick<Side, "count" | "days">) => s.count / s.days;

export function rateWords(s: Pick<Side, "count" | "days">): string {
	const rate = perDay(s);
	return rate > 0 && rate < 0.05 ? "under 0.1" : rate.toFixed(1);
}

// The change from B to A as a share of B; a change that rounds to nothing is said as such.
function percent(a: number, b: number): string {
	const share = Math.round((Math.abs(a - b) / b) * 100);
	return share === 0 ? "less than 1%" : `${share}%`;
}

const days = (n: number) => `${formatNumber(n)} ${n === 1 ? "day" : "days"}`;

// The difference between two periods in plain words, A against B. Periods of different lengths
// are compared per day; a percentage needs PERCENT_MIN reports on the smaller side.
export function differenceSentence(a: Side, b: Side): string {
	if (a.count === 0 && b.count === 0) return "No reports in either period.";
	const withPercent = Math.min(a.count, b.count) >= PERCENT_MIN;
	if (a.days === b.days) {
		if (a.count === b.count) return `The same number in both periods: ${reports(a.count)} each.`;
		const word = a.count > b.count ? "more" : "fewer";
		const share = withPercent ? `, ${percent(a.count, b.count)} ${word} than ${b.phrase}` : "";
		return `${reports(a.count)} ${a.phrase} against ${formatNumber(b.count)} ${b.phrase}: ${formatNumber(Math.abs(a.count - b.count))} ${word} ${a.phrase}${share}.`;
	}
	const head = `${rateWords(a)} a day ${a.phrase} against ${rateWords(b)} a day ${b.phrase}`;
	const detail = `${reports(a.count)} in ${days(a.days)} against ${formatNumber(b.count)} in ${days(b.days)}. The periods differ in length, so they are compared per day.`;
	if (rateWords(a) === rateWords(b)) return `${head}: about the same each day. ${detail}`;
	const word = perDay(a) > perDay(b) ? "more" : "fewer";
	const share = withPercent ? `${percent(perDay(a), perDay(b))} ${word}` : word;
	return `${head}: ${share} a day ${a.phrase}. ${detail}`;
}

export type Change = {
	classification: string;
	group: string;
	a: number;
	b: number;
	// A less B: in reports when the periods are the same length, else in reports per 100 days.
	change: number;
};

function tally(rows: readonly ReportRow[]): Map<string, ReportRow[]> {
	const out = new Map<string, ReportRow[]>();
	for (const r of rows) {
		const key = `${r.group}\u0000${r.classification}`;
		const list = out.get(key);
		if (list) list.push(r);
		else out.set(key, [r]);
	}
	return out;
}

const per100 = (count: number, days: number) => Math.round((count / days) * 100);

// The classifications that moved most between the periods, largest move first, ranked by the
// figure shown. `eligible` counts those with CHANGE_MIN reports in either period, moved or not.
export function changedMost(
	rowsA: readonly ReportRow[],
	rowsB: readonly ReportRow[],
	daysA: number,
	daysB: number,
	top: number,
): { changes: Change[]; eligible: number } {
	const inA = tally(rowsA);
	const inB = tally(rowsB);
	const out: Change[] = [];
	let eligible = 0;
	for (const key of new Set([...inA.keys(), ...inB.keys()])) {
		const [group = "", classification = ""] = key.split("\u0000");
		const a = inA.get(key)?.length ?? 0;
		const b = inB.get(key)?.length ?? 0;
		if (Math.max(a, b) < CHANGE_MIN) continue;
		eligible++;
		const change = daysA === daysB ? a - b : per100(a, daysA) - per100(b, daysB);
		if (change !== 0) out.push({ classification, group, a, b, change });
	}
	const changes = out
		.sort(
			(x, y) =>
				Math.abs(y.change) - Math.abs(x.change) || (x.classification < y.classification ? -1 : 1),
		)
		.slice(0, top);
	return { changes, eligible };
}

// "9 against 2", or per 100 days with the counts behind it when the lengths differ.
export function changeWords(c: Change, daysA: number, daysB: number): string {
	if (daysA === daysB) return `${formatNumber(c.a)} against ${formatNumber(c.b)}`;
	return `${formatNumber(per100(c.a, daysA))} against ${formatNumber(per100(c.b, daysB))} per 100 days (${formatNumber(c.a)} in ${days(daysA)}, ${formatNumber(c.b)} in ${formatNumber(daysB)})`;
}

export type Pair = { key: string; label: string; a: number; b: number };

// Reports in each group, in the fixed order.
export function groupPairs(rowsA: readonly ReportRow[], rowsB: readonly ReportRow[]): Pair[] {
	return GROUPS.map((g) => ({
		key: g.id,
		label: g.name,
		a: rowsA.filter((r) => r.group === g.id).length,
		b: rowsB.filter((r) => r.group === g.id).length,
	}));
}

const WEEKDAY_NAMES = [
	"Sunday",
	"Monday",
	"Tuesday",
	"Wednesday",
	"Thursday",
	"Friday",
	"Saturday",
];

function byWeekday(rows: readonly ReportRow[]): number[] {
	const out = [0, 0, 0, 0, 0, 0, 0];
	for (const r of rows) {
		const d = weekdayOf(dayNumber(r.date));
		out[d] = (out[d] ?? 0) + 1;
	}
	return out;
}

export function weekdayPairs(rowsA: readonly ReportRow[], rowsB: readonly ReportRow[]): Pair[] {
	const a = byWeekday(rowsA);
	const b = byWeekday(rowsB);
	return WEEKDAY_NAMES.map((name, i) => ({
		key: name,
		label: name,
		a: a[i] ?? 0,
		b: b[i] ?? 0,
	}));
}

// Both lists in date order, then id; a report in both appears once.
export function mergeByDate(a: readonly ReportRow[], b: readonly ReportRow[]): ReportRow[] {
	const out: ReportRow[] = [];
	const seen = new Set<string>();
	let i = 0;
	let j = 0;
	const before = (x: ReportRow, y: ReportRow) =>
		x.date < y.date || (x.date === y.date && x.id < y.id);
	while (i < a.length || j < b.length) {
		const x = a[i];
		const y = b[j];
		const next = x && (!y || before(x, y) || x.id === y.id) ? x : (y as ReportRow);
		if (next === x) i++;
		else j++;
		if (seen.has(next.id)) continue;
		seen.add(next.id);
		out.push(next);
	}
	return out;
}
