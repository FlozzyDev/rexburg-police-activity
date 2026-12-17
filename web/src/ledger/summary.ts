import type { ReportRow } from "../../../src/api/types";
import {
	dayAndMonth,
	formatDate,
	formatMonth,
	formatNumber,
	formatPercent,
	reports as nReports,
} from "../lib/format";
import { GROUPS, groupRank } from "../lib/groups";
import { dayNumber, partialMonth, weekdayOf } from "./dates";
import type { LayoutSpec, Placed } from "./layouts";

export type SummaryRow = { label: string; count: number };
export type Summary = { sentence: string; rows: SummaryRow[] };

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function counted<K>(rows: readonly ReportRow[], key: (r: ReportRow) => K): Map<K, number> {
	const out = new Map<K, number>();
	for (const r of rows) {
		const k = key(r);
		out.set(k, (out.get(k) ?? 0) + 1);
	}
	return out;
}

function most<K>(counts: Map<K, number>): [K, number] | null {
	let best: [K, number] | null = null;
	for (const entry of counts) if (best === null || entry[1] > best[1]) best = entry;
	return best;
}

function unpublished(rows: readonly ReportRow[]): string[] {
	const years = new Set(rows.map((r) => Number(r.date.slice(0, 4))));
	const out: string[] = [];
	for (let y = Math.min(...years); y <= Math.max(...years); y++)
		if (!years.has(y)) out.push(String(y));
	return out;
}

// Said where the reports are stacked by month, since the last stack is not a whole month.
function partialNote(rows: readonly ReportRow[], spec: LayoutSpec): string {
	const byMonth = spec.name === "months" || (spec.name === "split" && spec.inner === "months");
	const last = rows.at(-1)?.date;
	if (!byMonth || !last || !partialMonth(last)) return "";
	return `${formatMonth(last.slice(0, 7))} runs only ${throughWords(last)}, so its stack is not a whole month.`;
}

export function throughWords(date: string): string {
	return `through ${dayAndMonth(date)}`;
}

function monthRows(rows: readonly ReportRow[]): SummaryRow[] {
	return [...counted(rows, (r) => r.date.slice(0, 7))].map(([m, count]) => ({
		label: formatMonth(m),
		count,
	}));
}

export type MarkCounts = Pick<Placed, "marks" | "thinned" | "thinnedDays">;

const THINNED_PER: Record<LayoutSpec["name"], string> = {
	wall: "on a day",
	split: "on a day",
	months: "in a month",
	weekdays: "on a day of the week",
	groups: "in a group",
};

// How the marks stand for the reports, from the marks actually drawn.
export function markLine(rows: readonly ReportRow[], spec: LayoutSpec, placed: MarkCounts): string {
	const shown =
		spec.name === "split"
			? rows.filter((r) => spec.a.includes(r) || spec.b.includes(r)).length
			: rows.length;
	const left = rows.length - shown;
	const per =
		spec.name === "split" && spec.inner === "months" ? "in a month" : THINNED_PER[spec.name];
	const out = [
		placed.thinned > 1
			? `${formatNumber(placed.marks)} marks for ${nReports(shown)}: one for every ${placed.thinned} or fewer ${per}.`
			: placed.marks < shown
				? `${formatNumber(placed.marks)} marks for ${nReports(shown)}.`
				: `${formatNumber(placed.marks)} marks, one for each report.`,
	];
	if (placed.thinnedDays > 0) {
		out.push(
			`On the ${placed.thinnedDays === 1 ? "busiest day" : `${placed.thinnedDays} busiest days`}, fewer marks are drawn so each stays visible.`,
		);
	}
	if (left > 0) out.push(`${nReports(left)} outside the two periods are not shown.`);
	return out.join(" ");
}

// What an arrangement shows, in a sentence, and its figures as rows for a table.
export function summarise(
	rows: readonly ReportRow[],
	spec: LayoutSpec,
	placed: MarkCounts,
): Summary {
	const first = rows[0];
	const last = rows.at(-1);
	if (!first || !last) return { sentence: "There are no reports to show.", rows: [] };
	const parts = [
		`${nReports(rows.length)} from ${formatDate(first.date)} to ${formatDate(last.date)}`,
	];
	let table: SummaryRow[];

	switch (spec.name) {
		case "wall": {
			const top = most(counted(rows, (r) => r.date));
			parts.push("set out as a calendar, weeks running across and days of the week down.");
			if (top) parts.push(`The most on one day was ${nReports(top[1])}, on ${formatDate(top[0])}.`);
			table = monthRows(rows);
			break;
		}
		case "months": {
			const top = most(counted(rows, (r) => r.date.slice(0, 7)));
			parts.push("stacked by month.");
			if (top)
				parts.push(`The most in one month was ${nReports(top[1])}, in ${formatMonth(top[0])}.`);
			table = monthRows(rows);
			break;
		}
		case "weekdays": {
			const counts = counted(rows, (r) => weekdayOf(dayNumber(r.date)));
			table = WEEKDAYS.map((label, d) => ({ label, count: counts.get(d) ?? 0 }));
			const sorted = [...table].sort((a, b) => b.count - a.count);
			parts.push("stacked by day of the week.");
			parts.push(
				`${sorted[0]?.label} has the most (${formatNumber(sorted[0]?.count ?? 0)}), ${sorted.at(-1)?.label} the fewest (${formatNumber(sorted.at(-1)?.count ?? 0)}).`,
			);
			break;
		}
		case "groups": {
			const counts = counted(rows, (r) => groupRank(r.group));
			table = GROUPS.map((g, i) => ({ label: g.name, count: counts.get(i) ?? 0 }));
			const top = [...table].sort((a, b) => b.count - a.count)[0];
			parts.push("stacked by group.");
			if (top)
				parts.push(
					`The largest is ${top.label}, ${formatNumber(top.count)} (${formatPercent(top.count / rows.length)}).`,
				);
			break;
		}
		case "split": {
			let a = 0;
			let b = 0;
			for (const r of rows) {
				if (spec.a.includes(r)) a++;
				else if (spec.b.includes(r)) b++;
			}
			table = [
				{ label: spec.a.label, count: a },
				{ label: spec.b.label, count: b },
			];
			parts[0] = `${spec.a.label}, ${nReports(a)}, beside ${spec.b.label}, ${nReports(b)}, each ${spec.inner === "wall" ? "as a calendar" : "stacked by month"}.`;
			break;
		}
	}
	const sentence = [parts[0] + (spec.name === "split" ? "" : ","), ...parts.slice(1)].join(" ");
	const gaps = unpublished(rows);
	const notes = [
		gaps.length > 0 ? `No reports were published for ${gaps.join(" and ")}.` : "",
		partialNote(rows, spec),
		markLine(rows, spec, placed),
	];
	return { sentence: [sentence, ...notes].filter(Boolean).join(" "), rows: table };
}
