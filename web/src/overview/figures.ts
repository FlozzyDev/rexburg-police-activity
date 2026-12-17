import type {
	ClassificationCount,
	MetaResponse,
	OverviewResponse,
	ReportRow,
} from "../../../src/api/types";
import type { GroupId } from "../../../src/ingest/groups";
import { formatDate, formatMonth } from "../lib/format";
import { GROUPS } from "../lib/groups";
import { difference } from "../lib/month-sentences";
import { monthBefore } from "../lib/months";
import { topClassifications } from "../lib/query";
import { daysSoFar, monthSpan, overviewLead, shareWords } from "../lib/sentences";

export type HeroFigure = { value: number; label: string };

// The latest whole month; before there is one, the month so far.
export function heroFigure(o: OverviewResponse): HeroFigure | null {
	if (o.latestMonth) {
		return { value: o.latestMonth.count, label: `reports in ${formatMonth(o.latestMonth.month)}` };
	}
	if (o.currentMonth) {
		return {
			value: o.currentMonth.count,
			label: `reports from ${daysSoFar(o.currentMonth.through)}`,
		};
	}
	return null;
}

// The sentences beside the figure: how it compares with the month before, and what most reports
// are. Built from the overview alone, so the hero is whole before anything else arrives.
export function heroLead(o: OverviewResponse): { comparison: string | null; share: string | null } {
	const latest = o.latestMonth;
	let comparison: string | null = null;
	if (latest) {
		const before = monthBefore(latest.month);
		const total = o.byMonth.find((m) => m.month === before)?.count ?? null;
		comparison =
			total === null
				? `There are no reports for ${formatMonth(before)} to compare it with.`
				: `That is ${difference(
						{ month: before, throughDay: null, total, change: latest.count - total },
						latest.month,
					)}.`;
	}
	// Without a month of its own, overviewLead gives only its sentence on the twelve months.
	const share = overviewLead({ ...o, latestMonth: null, currentMonth: null }) || null;
	return { comparison, share };
}

export type TrendPoint = { month: string; count: number; partial: boolean };

// The twelve months the bands cover, in words; a month still under way ends at its last report.
export function recentSpan(o: OverviewResponse): string {
	const { from, to } = o.recent;
	const through = o.currentMonth?.month === to ? o.currentMonth.through : null;
	if (!through) return monthSpan(from, to);
	const start = formatMonth(from);
	const sameYear = from.slice(0, 4) === through.slice(0, 4);
	return `1 ${sameYear ? start.split(" ")[0] : start} to ${formatDate(through)}`;
}

export type BandData = {
	id: GroupId;
	name: string;
	description: string;
	count: number;
	share: string;
	span: string;
	from: string;
	top: ClassificationCount[];
	// The period the top three are counted over.
	topSpan: string;
	// The group's reports in each of the twelve months; null until the reports are loaded.
	trend: TrendPoint[] | null;
};

const TOP = 3;

// `published` is what /api/meta gives for every report, the fallback until the reports arrive.
export function groupBands(
	o: OverviewResponse,
	published: Pick<MetaResponse, "classifications" | "firstDate"> | null,
	reports: readonly ReportRow[] | null,
): BandData[] {
	const total = o.recent.byGroup.reduce((sum, g) => sum + g.count, 0);
	const months = o.byMonth
		.filter((m) => m.count !== null && m.month >= o.recent.from && m.month <= o.recent.to)
		.map((m) => m.month);
	const span = recentSpan(o);
	const recent =
		reports?.filter(
			(r) => r.date.slice(0, 7) >= o.recent.from && r.date.slice(0, 7) <= o.recent.to,
		) ?? null;
	const perMonth = new Map<string, number>();
	for (const r of recent ?? []) {
		const key = `${r.group} ${r.date.slice(0, 7)}`;
		perMonth.set(key, (perMonth.get(key) ?? 0) + 1);
	}
	const since = published?.firstDate
		? `since ${formatMonth(published.firstDate.slice(0, 7))}`
		: "all reports";
	return GROUPS.map((g) => {
		const count = o.recent.byGroup.find((c) => c.group === g.id)?.count ?? 0;
		return {
			id: g.id,
			name: g.name,
			description: g.description,
			count,
			share: total > 0 ? shareWords(count / total) : "none",
			span,
			from: `${o.recent.from}-01`,
			top: recent
				? topClassifications(
						recent.filter((r) => r.group === g.id),
						TOP,
					)
				: (published?.classifications ?? [])
						.filter((c) => c.group === g.id)
						.sort((a, b) => b.count - a.count || a.classification.localeCompare(b.classification))
						.slice(0, TOP),
			topSpan: recent ? span : since,
			trend: recent
				? months.map((month) => ({
						month,
						count: perMonth.get(`${g.id} ${month}`) ?? 0,
						partial: month === o.currentMonth?.month,
					}))
				: null,
		};
	});
}
