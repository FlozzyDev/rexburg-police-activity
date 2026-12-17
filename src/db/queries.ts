import type { ClassificationCount, GroupCount, SummaryResponse, WeekdayCount } from "../api/types";
import { GROUPS } from "../ingest/groups";

export function nextMonth(month: string): string {
	const year = Number(month.slice(0, 4));
	const m = Number(month.slice(5, 7));
	return m === 12 ? `${year + 1}-01` : `${year}-${String(m + 1).padStart(2, "0")}`;
}

function everyMonth(counts: Map<string, number>) {
	const months = [...counts.keys()].sort();
	const first = months[0];
	const last = months.at(-1);
	if (first === undefined || last === undefined) return [];
	const out: { month: string; count: number }[] = [];
	for (let month = first; month <= last; month = nextMonth(month))
		out.push({ month, count: counts.get(month) ?? 0 });
	return out;
}

export function addTo<K>(counts: Map<K, number>, key: K, n: number) {
	counts.set(key, (counts.get(key) ?? 0) + n);
}

export function byGroup(counts: Map<string, number>): GroupCount[] {
	return GROUPS.map((g) => ({ group: g.id, count: counts.get(g.id) ?? 0 }));
}

export function byWeekday(counts: Map<number, number>): WeekdayCount[] {
	return [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, count: counts.get(weekday) ?? 0 }));
}

export function byText(a: string, b: string): number {
	return a < b ? -1 : a > b ? 1 : 0;
}

// Most common first; ties by name.
export function byClassification(entries: Iterable<ClassificationCount>): ClassificationCount[] {
	return [...entries].sort(
		(a, b) => b.count - a.count || byText(a.classification, b.classification),
	);
}

// Keyed by classification and group together.
export function countClassifications(
	cells: Iterable<ClassificationCount>,
): Map<string, ClassificationCount> {
	const counts = new Map<string, ClassificationCount>();
	for (const cell of cells) {
		const key = JSON.stringify([cell.classification, cell.group]);
		const entry = counts.get(key);
		if (entry) entry.count += cell.count;
		else
			counts.set(key, {
				classification: cell.classification,
				group: cell.group,
				count: cell.count,
			});
	}
	return counts;
}

export type DayCell = {
	month: string;
	date: string;
	weekday: number;
	classification: string;
	group: string;
	count: number;
};

// Counts per day and classification, for the given months or for every month.
export async function dayCells(db: D1Database, months?: string[]): Promise<DayCell[]> {
	const filter = months ? "WHERE month IN (SELECT value FROM json_each(?1))" : "";
	const statement = db.prepare(
		`SELECT month, date, CAST(strftime('%w', date) AS INTEGER) AS weekday, classification,
	group_id AS "group", count(*) AS count
FROM records ${filter} GROUP BY 1, 2, 3, 4, 5`,
	);
	const { results } = await (months
		? statement.bind(JSON.stringify(months))
		: statement
	).all<DayCell>();
	return results;
}

export async function dateRange(
	db: D1Database,
): Promise<{ first: string | null; last: string | null }> {
	const row = await db
		.prepare("SELECT min(date) AS first, max(date) AS last FROM records")
		.first<{ first: string | null; last: string | null }>();
	return { first: row?.first ?? null, last: row?.last ?? null };
}

type Cell = {
	classification: string;
	group: string;
	month: string;
	weekday: number;
	count: number;
};

// One pass over every record: D1 bills rows read, so the four breakdowns come from one GROUP BY.
export async function summarise(db: D1Database): Promise<SummaryResponse> {
	const { results } = await db
		.prepare(
			`SELECT classification, group_id AS "group", month,
	CAST(strftime('%w', date) AS INTEGER) AS weekday, count(*) AS count
FROM records GROUP BY 1, 2, 3, 4`,
		)
		.all<Cell>();

	let total = 0;
	const groups = new Map<string, number>();
	const months = new Map<string, number>();
	const weekdays = new Map<number, number>();
	for (const cell of results) {
		total += cell.count;
		addTo(groups, cell.group, cell.count);
		addTo(months, cell.month, cell.count);
		addTo(weekdays, cell.weekday, cell.count);
	}

	return {
		total,
		byGroup: byGroup(groups),
		byClassification: byClassification(countClassifications(results).values()),
		byMonth: everyMonth(months),
		byWeekday: byWeekday(weekdays),
	};
}
