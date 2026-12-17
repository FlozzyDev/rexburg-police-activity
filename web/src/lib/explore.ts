import { lastDay } from "../../../src/api/filters";
import type { Filters, MonthCount } from "../../../src/api/types";
import { formatDate, formatNumber } from "./format";
import { groupInfo } from "./groups";

export type DataRange = { first: string; last: string };

// "a", "a or b", "a, b or c"
function joined(items: readonly string[], word: "or" | "and"): string {
	if (items.length <= 1) return items.join("");
	return `${items.slice(0, -1).join(", ")} ${word} ${items.at(-1)}`;
}

const either = (items: readonly string[]) => joined(items, "or");

export function loadingLine(years: readonly string[]): string {
	return `Loading the reports for ${joined(years, "and")}…`;
}

// A missing end of the span is the data's own end, unless that would cross the end that was given;
// then the span is open on that side.
export function dateSpan(
	from: string | undefined,
	to: string | undefined,
	range: DataRange,
): string {
	const start = from ?? (to !== undefined && to < range.first ? undefined : range.first);
	const end = to ?? (from !== undefined && from > range.last ? undefined : range.last);
	if (start === undefined) return `up to ${formatDate(end ?? range.last)}`;
	if (end === undefined) return `from ${formatDate(start)} onwards`;
	if (start === end) return `on ${formatDate(start)}`;
	return `from ${spanWords(start, end)}`;
}

// "4 to 6 March 2026", "4 March to 6 May 2026", "30 December 2024 to 2 January 2026".
export function spanWords(start: string, end: string): string {
	if (start === end) return formatDate(start);
	const first =
		start.slice(0, 7) === end.slice(0, 7)
			? String(Number(start.slice(8)))
			: start.slice(0, 4) === end.slice(0, 4)
				? formatDate(start).slice(0, -5)
				: formatDate(start);
	return `${first} to ${formatDate(end)}`;
}

// "1,204 reports from 1 January to 15 December 2026 in Traffic matching “bicycle”."
export function resultSentence(total: number, filters: Filters, range: DataRange): string {
	const count =
		total === 0 ? "No reports" : `${formatNumber(total)} ${total === 1 ? "report" : "reports"}`;
	const parts = [count, dateSpan(filters.from, filters.to, range)];
	if (filters.groups.length > 0)
		parts.push(`in ${either(filters.groups.map((g) => groupInfo(g).name))}`);
	if (filters.classifications.length > 0)
		parts.push(`classified ${either(filters.classifications)}`);
	if (filters.q) parts.push(`matching “${filters.q}”`);
	return `${parts.join(" ")}.`;
}

function nextMonth(month: string): string {
	const year = Number(month.slice(0, 4));
	const m = Number(month.slice(5, 7));
	return m === 12 ? `${year + 1}-01` : `${year}-${String(m + 1).padStart(2, "0")}`;
}

export type SeriesPoint = { month: string; count: number | null };

// Every month of the chosen span that the data reaches. A month no report covers is null, so
// it is drawn as a gap; a covered month with no matching report is zero.
export function monthSeries(
	filters: Filters,
	range: DataRange,
	covered: readonly MonthCount[],
	byMonth: readonly MonthCount[],
): { points: SeriesPoint[]; partialThrough?: string } {
	const start = filters.from && filters.from > range.first ? filters.from : range.first;
	const end = filters.to && filters.to < range.last ? filters.to : range.last;
	if (start > end) return { points: [] };
	const has = new Set(covered.map((m) => m.month));
	const counts = new Map(byMonth.map((m) => [m.month, m.count]));
	const points: SeriesPoint[] = [];
	const last = end.slice(0, 7);
	for (let month = start.slice(0, 7); month <= last; month = nextMonth(month)) {
		points.push({ month, count: has.has(month) ? (counts.get(month) ?? 0) : null });
	}
	return end === lastDay(last) ? { points } : { points, partialThrough: end };
}

function dayAfter(date: string): string {
	const month = date.slice(0, 7);
	if (date === lastDay(month)) return `${nextMonth(month)}-01`;
	return `${month}-${String(Number(date.slice(8)) + 1).padStart(2, "0")}`;
}

// The first day of the twelve months that end on `last`.
export function twelveMonthsTo(last: string): string {
	const month = `${Number(last.slice(0, 4)) - 1}-${last.slice(5, 7)}`;
	const sameDay = `${month}-${last.slice(8)}`;
	return dayAfter(sameDay > lastDay(month) ? lastDay(month) : sameDay);
}

export function withDefaultSpan(filters: Filters, range: DataRange): Filters {
	if (filters.from !== undefined || filters.to !== undefined) return filters;
	return { ...filters, from: twelveMonthsTo(range.last) };
}

// The other way, so the default stays out of the address.
export function withoutDefaultSpan(filters: Filters, range: DataRange): Filters {
	if (filters.to !== undefined || filters.from !== twelveMonthsTo(range.last)) return filters;
	const { from: _, ...rest } = filters;
	return rest;
}

// The page says so in place of results; the dates themselves are well formed.
export function spanProblem(filters: Filters): string | null {
	if (filters.from === undefined || filters.to === undefined || filters.from <= filters.to)
		return null;
	return `The start date, ${formatDate(filters.from)}, is after the end date, ${formatDate(filters.to)}.`;
}

export type PageLink = number | "gap";

// The first, the last, and the pages next to the current one, with a gap where pages are skipped.
export function pageLinks(page: number, pageCount: number): PageLink[] {
	const wanted = new Set([1, pageCount, page - 1, page, page + 1]);
	const pages = [...wanted].filter((p) => p >= 1 && p <= pageCount).sort((a, b) => a - b);
	const out: PageLink[] = [];
	for (const p of pages) {
		const previous = out.at(-1);
		if (typeof previous === "number" && p - previous > 1) out.push("gap");
		out.push(p);
	}
	return out;
}

// What the Explore page holds, for its description.
export const EXPLORE_DESCRIPTION =
	"Every report the Rexburg Police Department has published, by period, group, classification or the words of its synopsis, with any two periods side by side.";
