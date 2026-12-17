import { lastDay } from "../../../src/api/filters";
import type { DayCount, GroupCount, MonthResponse } from "../../../src/api/types";
import { dayAndMonth, formatMonth, formatNumber, formatPercent, reports } from "./format";
import { GROUPS } from "./groups";
import { monthBefore, yearBefore } from "./months";

// Below this many reports a percentage says more than the numbers do.
const PERCENT_BASE = 30;

type Comparison = NonNullable<MonthResponse["sameMonthLastYear"]>;

const monthName = (month: string) => formatMonth(month).split(" ")[0] ?? month;

// A month in the same year as `month` is named alone ("October"); otherwise with its year.
export function monthLabel(other: string, month: string): string {
	return other.slice(0, 4) === month.slice(0, 4) ? monthName(other) : formatMonth(other);
}

// Days 1 to `throughDay` of `other`, or null when that is the whole month.
function partOf(other: string, throughDay: number | null): number | null {
	if (throughDay === null || throughDay >= Number(lastDay(other).slice(8))) return null;
	return throughDay;
}

// The part of the other month a comparison covers, in a sentence: the whole month, or its first days.
export function periodLabel(other: string, month: string, throughDay: number | null): string {
	const name = monthLabel(other, month);
	const days = partOf(other, throughDay);
	if (days === null) return name;
	if (days === 1) return `1 ${name}`;
	return `the first ${days} days of ${name}`;
}

// The same period as a column heading: "1 to 15 November".
export function periodHeading(other: string, month: string, throughDay: number | null): string {
	const name = monthLabel(other, month);
	const days = partOf(other, throughDay);
	if (days === null) return name;
	return days === 1 ? `1 ${name}` : `1 to ${days} ${name}`;
}

// "57 fewer than October, which had 384: a fall of 15%"
export function difference(comparison: Comparison, month: string): string {
	const label = periodLabel(comparison.month, month, comparison.throughDay);
	const base = comparison.total;
	const { change } = comparison;
	if (change === 0) return `the same as ${label}, which also had ${formatNumber(base)}`;
	const more = change > 0;
	const words = `${formatNumber(Math.abs(change))} ${more ? "more" : "fewer"} than ${label}, which had ${formatNumber(base)}`;
	if (base < PERCENT_BASE) return words;
	return `${words}: a ${more ? "rise" : "fall"} of ${formatPercent(Math.abs(change) / base)}`;
}

export function monthLead(m: MonthResponse): string[] {
	const name = formatMonth(m.month);
	const sentences = [
		m.partial
			? `There are ${reports(m.total)} for ${name} so far, through ${dayAndMonth(m.through)}.`
			: `The department recorded ${reports(m.total)} in ${name}.`,
	];
	const { previousMonth: before, sameMonthLastYear: yearAgo } = m;
	if (before) sentences.push(`That is ${difference(before, m.month)}.`);
	if (yearAgo) sentences.push(`${before ? "It is" : "That is"} ${difference(yearAgo, m.month)}.`);
	if (!before && !yearAgo) {
		sentences.push(
			"There are no reports for the month before or for the same month a year earlier, so there is nothing to compare it with.",
		);
	} else if (!before || !yearAgo) {
		const missing = before ? yearBefore(m.month) : monthBefore(m.month);
		sentences.push(`There are no reports for ${formatMonth(missing)} to compare with.`);
	}
	return sentences;
}

// Why "What changed" has no table, or what its figures cover.
export function changesNote(m: MonthResponse): string {
	const before = m.previousMonth;
	if (!before) {
		return `There are no reports for ${formatMonth(monthBefore(m.month))}, so there is nothing to set this month against.`;
	}
	const label = monthLabel(before.month, m.month);
	if (partOf(before.month, before.throughDay) === null) {
		return `The largest differences from ${label}, by classification.`;
	}
	return `The largest differences from ${periodLabel(before.month, m.month, before.throughDay)}, by classification, both months counted over the same days.`;
}

export function busiestDaySentence(byDay: readonly DayCount[]): string | null {
	const most = Math.max(0, ...byDay.map((d) => d.count));
	if (most === 0) return null;
	const days = byDay.filter((d) => d.count === most).map((d) => dayAndMonth(d.date));
	if (days.length === 1) return `The busiest day was ${days[0]}, with ${reports(most)}.`;
	if (days.length <= 3) {
		return `The most on any one day was ${reports(most)}, on ${days.slice(0, -1).join(", ")} and ${days.at(-1)}.`;
	}
	return `The most on any one day was ${reports(most)}, on ${days.length} different days.`;
}

export type GroupChange = { group: string; count: number; change: string | null };

// Each group with reports in the month or the one before, in the fixed order, and how it compares
// with the month before in words. `before` is that month's groups over the days the comparison
// covers (all of it, or as many days as a partial month has); null when there is no month before.
export function groupChanges(
	m: MonthResponse,
	before: readonly GroupCount[] | null,
): GroupChange[] {
	const previous = m.previousMonth;
	const countIn = (rows: readonly GroupCount[] | null, id: string) =>
		rows?.find((g) => g.group === id)?.count ?? 0;
	return GROUPS.map((g) => {
		const count = countIn(m.byGroup, g.id);
		const was = countIn(before, g.id);
		const change =
			previous && before
				? difference(
						{
							month: previous.month,
							throughDay: previous.throughDay,
							total: was,
							change: count - was,
						},
						m.month,
					)
				: null;
		return { group: g.id, count, was, change };
	})
		.filter((g) => g.count > 0 || g.was > 0)
		.map(({ group, count, change }) => ({ group, count, change }));
}
