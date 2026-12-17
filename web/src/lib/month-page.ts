import type { GroupCount, ReportRow } from "../../../src/api/types";
import { dayNumber, daysInMonth, pad2, weekdayOf } from "../ledger/dates";
import { groupRank, inGroupOrder } from "./groups";

// The reports of `month`, or of its first `throughDay` days, so a partial month is set against
// the same days of another.
export function reportsOf(
	reports: readonly ReportRow[],
	month: string,
	throughDay: number | null = null,
): ReportRow[] {
	return reports.filter(
		(r) =>
			r.date.slice(0, 7) === month &&
			(throughDay === null || Number(r.date.slice(8, 10)) <= throughDay),
	);
}

export function groupCounts(reports: readonly ReportRow[]): GroupCount[] {
	const counts = new Map<string, number>();
	for (const r of reports) counts.set(r.group, (counts.get(r.group) ?? 0) + 1);
	return inGroupOrder([...counts].map(([group, count]) => ({ group, count })));
}

export type CalendarDay = {
	date: string;
	day: number;
	// One group per report, in the fixed group order.
	groups: string[];
	// False for a day after the last report of a month still under way.
	published: boolean;
};

// The month as a calendar: `offset` empty cells before the 1st so it falls on its weekday
// (Sunday first), then every day of the month.
export function monthCalendar(
	month: string,
	through: string,
	reports: readonly ReportRow[],
): { offset: number; days: CalendarDay[] } {
	const byDate = new Map<string, string[]>();
	for (const r of reports) byDate.set(r.date, [...(byDate.get(r.date) ?? []), r.group]);
	const days = Array.from({ length: daysInMonth(month) }, (_, i) => {
		const date = `${month}-${pad2(i + 1)}`;
		const groups = (byDate.get(date) ?? []).sort((a, b) => groupRank(a) - groupRank(b));
		return { date, day: i + 1, groups, published: date <= through };
	});
	return { offset: weekdayOf(dayNumber(`${month}-01`)), days };
}
