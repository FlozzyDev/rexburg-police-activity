import type { GroupCount, MonthResponse, OverviewResponse } from "../../../src/api/types";
import { weekdayColumns } from "../charts/items";
import { dayAndMonth, formatMonth, formatNumber, reports } from "../lib/format";
import { GROUPS } from "../lib/groups";
import { difference } from "../lib/month-sentences";
import { monthBefore } from "../lib/months";
import { daysSoFar, shareWords, soFarSentence, weekdaySentence } from "../lib/sentences";

export type StepLayout = "wall" | "groups" | "weekdays" | "months";
// Inclusive date ranges whose reports stay at full strength; an empty list dims every mark.
export type DateRange = { from: string; to: string };

export type Step = {
	id: "reports" | "unpublished" | "groups" | "week" | "months" | "soFar";
	label: string;
	text: string;
	layout: StepLayout;
	highlight: DateRange[] | null;
};

const monthRange = (month: string): DateRange => ({ from: `${month}-01`, to: `${month}-31` });

function list(items: readonly string[]): string {
	if (items.length <= 1) return items.join("");
	return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

type Year = { year: string; count: number };

// Each year from the first month to the last, with its reports; a year whose months are all
// unpublished has a count of null.
export function yearTotals(o: OverviewResponse): { year: string; count: number | null }[] {
	const out = new Map<string, number | null>();
	for (const m of o.byMonth) {
		const year = m.month.slice(0, 4);
		const now = out.get(year) ?? null;
		out.set(year, m.count === null ? now : (now ?? 0) + m.count);
	}
	return [...out].map(([year, count]) => ({ year, count }));
}

export function reportsStep(o: OverviewResponse): Step {
	const years = yearTotals(o).filter((y): y is Year => y.count !== null);
	const total = years.reduce((sum, y) => sum + y.count, 0);
	const partial = o.latestYear.partial ? o.latestYear.year : null;
	const year = (y: string) =>
		y === partial ? `${y} through ${dayAndMonth(o.latestYear.through)}` : y;
	const parts = years.map((y) => `${formatNumber(y.count)} in ${year(y.year)}`);
	const detail = years.length > 1 ? `: ${list(parts)}` : `, all in ${year(years[0]?.year ?? "")}`;
	return {
		id: "reports",
		label: "One mark, one report",
		text: `Every mark is one report. The department has published ${reports(total)}${years.length > 0 ? detail : ""}.`,
		layout: "wall",
		highlight: null,
	};
}

export function unpublishedStep(o: OverviewResponse): Step | null {
	const missing = yearTotals(o)
		.filter((y) => y.count === null)
		.map((y) => y.year);
	if (missing.length === 0) return null;
	const many = missing.length > 1;
	return {
		id: "unpublished",
		label: "The open year",
		text: `The reports for ${list(missing)} were not published. That is not the same as ${many ? "years" : "a year"} with no activity: the hatched band marks the gap.`,
		layout: "wall",
		highlight: [],
	};
}

// `groups` counts every report; null while they are not known.
export function groupsStep(groups: readonly GroupCount[] | null): Step {
	const base = { id: "groups", label: "Seven groups", layout: "groups", highlight: null } as const;
	const total = groups?.reduce((sum, g) => sum + g.count, 0) ?? 0;
	if (!groups || total === 0) {
		return {
			...base,
			text: "The marks gather into the seven groups this site sorts the department's classifications into.",
		};
	}
	const counts = GROUPS.map((g) => ({
		name: g.name,
		count: groups.find((c) => c.group === g.id)?.count ?? 0,
	}));
	const top = Math.max(...counts.map((c) => c.count));
	const largest = counts.filter((c) => c.count === top);
	const share = shareWords(top / total);
	const text =
		largest.length === 1
			? `Gathered into the seven groups, the largest is ${largest[0]?.name}: ${reports(top)}, ${share} of them all.`
			: `Gathered into the seven groups, the largest are ${list(largest.map((c) => c.name))}, with ${reports(top)} each, ${share} of them all.`;
	return { ...base, text };
}

export function weekStep(o: OverviewResponse): Step {
	// weekdaySentence says nothing when every day is level or more than two share an end.
	const sentence = weekdaySentence(o.byWeekday);
	const counts = weekdayColumns(o.byWeekday).map((c) => c.value);
	const low = Math.min(...counts);
	const high = Math.max(...counts);
	const level =
		low === high
			? `every day has ${reports(high)}.`
			: `several days share the most or the fewest, between ${formatNumber(low)} and ${reports(high)} each.`;
	return {
		id: "week",
		label: "A typical week",
		text: sentence ? `By day of the week: ${sentence}` : `By day of the week, ${level}`,
		layout: "weekdays",
		highlight: null,
	};
}

// A month the data may not cover whole: the first, one beside a month with no reports, and the
// month under way.
export function partialMonths(o: OverviewResponse): Set<string> {
	const out = new Set<string>();
	o.byMonth.forEach((m, i) => {
		if (m.count === null) return;
		const before = o.byMonth[i - 1];
		const after = o.byMonth[i + 1];
		if (!before || before.count === null || (after && after.count === null)) out.add(m.month);
	});
	if (o.currentMonth) out.add(o.currentMonth.month);
	return out;
}

// The busiest months, all of them on a tie, and the quietest month the data covers whole.
export function monthsStep(o: OverviewResponse): Step {
	const partial = partialMonths(o);
	const known = o.byMonth.filter((m): m is { month: string; count: number } => m.count !== null);
	const step = { id: "months", label: "Month by month", layout: "months" } as const;
	if (known.length === 0) return { ...step, text: "Stacked by month.", highlight: null };
	const top = Math.max(...known.map((m) => m.count));
	const most = known.filter((m) => m.count === top);
	const whole = known.filter((m) => !partial.has(m.month));
	const low = Math.min(...whole.map((m) => m.count));
	const fewest = whole.find((m) => m.count === low && !most.includes(m));
	const quiet = fewest
		? `; the fewest in a whole month was ${formatNumber(fewest.count)}, in ${formatMonth(fewest.month)}`
		: "";
	const where =
		most.length > 1
			? `in each of ${list(most.map((m) => formatMonth(m.month)))}`
			: `in ${formatMonth(most[0]?.month ?? "")}`;
	return {
		...step,
		text: `Stacked by month, the most was ${formatNumber(top)}, ${where}${quiet}.`,
		highlight: most.map((m) => monthRange(m.month)),
	};
}

// `month` is the current month's own response, for the comparison; it may not have arrived.
export function soFarStep(o: OverviewResponse, month: MonthResponse | null): Step | null {
	const current = o.currentMonth;
	if (!current) return null;
	const day = current.through.slice(8, 10);
	const before = monthBefore(current.month);
	const theMonth = month?.month === current.month ? month : null;
	return {
		id: "soFar",
		label: "This month so far",
		text: theMonth
			? soFarSentence(theMonth)
			: `There are ${reports(current.count)} from ${daysSoFar(current.through)}.`,
		layout: "months",
		highlight: [
			{ from: `${current.month}-01`, to: current.through },
			{ from: `${before}-01`, to: `${before}-${day}` },
		],
	};
}

export function introSteps(
	o: OverviewResponse,
	groups: readonly GroupCount[] | null,
	month: MonthResponse | null,
): Step[] {
	return [
		reportsStep(o),
		unpublishedStep(o),
		groupsStep(groups),
		weekStep(o),
		monthsStep(o),
		soFarStep(o, month),
	].filter((s): s is Step => s !== null);
}

// The mono strip under the header: the count, the date it runs through and the comparison.
export function soFarStrip(o: OverviewResponse, month: MonthResponse | null): string[] {
	const current = o.currentMonth;
	if (!current) return [];
	const parts = ["This month so far", reports(current.count), daysSoFar(current.through)];
	const before = month?.month === current.month ? month.previousMonth : null;
	if (before && before.throughDay !== null) parts.push(difference(before, current.month));
	return parts;
}
