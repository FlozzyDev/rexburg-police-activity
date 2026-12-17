import { lastDay } from "../api/filters";
import type {
	ClassificationChange,
	DayCount,
	MetaResponse,
	MonthData,
	MonthResponse,
	OverviewResponse,
	ReportRow,
	StatusResponse,
} from "../api/types";
import { GROUPS } from "../ingest/groups";
import {
	addTo,
	byClassification,
	byGroup,
	byText,
	byWeekday,
	countClassifications,
	type DayCell,
	dateRange,
	dayCells,
	nextMonth,
	summarise,
} from "./queries";
import { listSourceFiles, markStatus, runTimes, STATUS_CHANGED, setAsideTotal } from "./store";

// Its `built` is the time the data last changed; any document built at or before it is stale.
export const DATA_CHANGED = "data:changed";

// The stored document for a key, or a fresh one that is then stored. A null is stored too, so a
// key with nothing to show is not rebuilt on every request.
// A document is stamped with the time its build started, so one that read the data before an
// ingest finished is older than that ingest's mark and is rebuilt on the next request. Requests
// that arrive together during a rebuild each build; the store keeps the newest stamp, so a build
// that loses the race changes nothing, and no build clears or moves a mark.
export async function getSnapshot<T>(
	db: D1Database,
	key: string,
	build: () => Promise<T | null>,
	now: () => string,
): Promise<T | null> {
	const { results } = await db
		.prepare("SELECT key, json, built FROM snapshots WHERE key IN (?1, ?2)")
		.bind(key, DATA_CHANGED)
		.all<{ key: string; json: string; built: string }>();
	const row = results.find((r) => r.key === key);
	const changed = results.find((r) => r.key === DATA_CHANGED)?.built ?? "";
	if (row && row.built > changed) return JSON.parse(row.json) as T;
	const started = now();
	const value = await build();
	await db.prepare(STORE).bind(key, JSON.stringify(value), started).run();
	return value;
}

const STORE = `INSERT INTO snapshots (key, json, built) VALUES (?1, ?2, ?3)
ON CONFLICT (key) DO UPDATE SET json = excluded.json, built = excluded.built
WHERE excluded.built > snapshots.built`;

export async function clearSnapshots(db: D1Database, now: string): Promise<void> {
	await db.batch([
		db.prepare("DELETE FROM snapshots"),
		db
			.prepare("INSERT INTO snapshots (key, json, built) VALUES (?1, 'null', ?2)")
			.bind(DATA_CHANGED, now),
		markStatus(db),
	]);
}

export type MetaSnapshot = Omit<MetaResponse, "lastChecked" | "lastUpdated">;

export async function getMeta(db: D1Database, now: () => string): Promise<MetaSnapshot> {
	return (await getSnapshot(db, "meta", () => buildMeta(db), now)) as MetaSnapshot;
}

export async function buildMeta(db: D1Database): Promise<MetaSnapshot> {
	const [summary, range, setAside] = await Promise.all([
		summarise(db),
		dateRange(db),
		setAsideTotal(db),
	]);
	return {
		firstDate: range.first,
		lastDate: range.last,
		total: summary.total,
		groups: GROUPS.map((g, i) => ({
			id: g.id,
			name: g.name,
			description: g.description,
			count: summary.byGroup[i]?.count ?? 0,
		})),
		classifications: summary.byClassification,
		months: summary.byMonth.filter((m) => m.count > 0),
		setAside,
	};
}

function monthBefore(month: string): string {
	const year = Number(month.slice(0, 4));
	const m = Number(month.slice(5, 7));
	return m === 1 ? `${year - 1}-12` : `${year}-${String(m - 1).padStart(2, "0")}`;
}

function yearBefore(month: string): string {
	return `${Number(month.slice(0, 4)) - 1}${month.slice(4)}`;
}

function isPartial(month: string, through: string, latest: string): boolean {
	return month === latest && through < lastDay(month);
}

type MonthTotals = { totals: Map<string, number>; through: Map<string, string> };

function monthTotals(cells: DayCell[]): MonthTotals {
	const totals = new Map<string, number>();
	const through = new Map<string, string>();
	for (const cell of cells) {
		addTo(totals, cell.month, cell.count);
		if (cell.date > (through.get(cell.month) ?? "")) through.set(cell.month, cell.date);
	}
	return { totals, through };
}

export async function buildOverview(db: D1Database): Promise<OverviewResponse | null> {
	const cells = await dayCells(db);
	const { totals, through } = monthTotals(cells);
	const months = [...totals.keys()].sort();
	const first = months[0];
	const latest = months.at(-1);
	if (first === undefined || latest === undefined) return null;
	const latestThrough = through.get(latest) ?? latest;
	const partial = isPartial(latest, latestThrough, latest);
	const complete = partial ? months.at(-2) : latest;
	const count = (month: string) => totals.get(month) ?? 0;
	const year = latest.slice(0, 4);
	const before = String(Number(year) - 1);
	const yearPartial = latestThrough < `${year}-12-31`;
	// A part year is compared with the same span of the year before, never with a whole year.
	const beforeThrough = yearPartial ? `${before}${latestThrough.slice(4)}` : null;
	const beforeCount = cells
		.filter((c) => c.date.startsWith(before) && (beforeThrough === null || c.date <= beforeThrough))
		.reduce((sum, c) => sum + c.count, 0);
	const recent = months.slice(-12);
	const recentSet = new Set(recent);
	const groups = new Map<string, number>();
	const weekdays = new Map<number, number>();
	for (const cell of cells) {
		addTo(weekdays, cell.weekday, cell.count);
		if (recentSet.has(cell.month)) addTo(groups, cell.group, cell.count);
	}
	const lastYear = complete === undefined ? undefined : yearBefore(complete);

	const byMonth: OverviewResponse["byMonth"] = [];
	for (let m = first; m <= latest; m = nextMonth(m))
		byMonth.push({ month: m, count: totals.get(m) ?? null });

	return {
		latestMonth: complete === undefined ? null : { month: complete, count: count(complete) },
		sameMonthLastYear:
			lastYear !== undefined && totals.has(lastYear)
				? { month: lastYear, count: count(lastYear) }
				: null,
		currentMonth: partial
			? { month: latest, count: count(latest), partial: true, through: latestThrough }
			: null,
		latestYear: {
			year,
			count: months.filter((m) => m.startsWith(year)).reduce((sum, m) => sum + count(m), 0),
			partial: yearPartial,
			through: latestThrough,
		},
		previousYear: months.some((m) => m.startsWith(before))
			? { year: before, count: beforeCount, through: beforeThrough }
			: null,
		recent: { from: recent[0] ?? latest, to: latest, byGroup: byGroup(groups) },
		byMonth,
		byWeekday: byWeekday(weekdays),
	};
}

function changes(current: DayCell[], previous: DayCell[]) {
	const now = countClassifications(current);
	const then = countClassifications(previous);
	const all: ClassificationChange[] = [];
	for (const key of new Set([...now.keys(), ...then.keys()])) {
		const entry = now.get(key) ?? then.get(key);
		if (!entry) continue;
		const count = now.get(key)?.count ?? 0;
		const before = then.get(key)?.count ?? 0;
		all.push({
			classification: entry.classification,
			group: entry.group,
			count,
			previous: before,
			change: count - before,
		});
	}
	return {
		rises: all
			.filter((c) => c.change > 0)
			.sort((a, b) => b.change - a.change || byText(a.classification, b.classification))
			.slice(0, 3),
		falls: all
			.filter((c) => c.change < 0)
			.sort((a, b) => a.change - b.change || byText(a.classification, b.classification))
			.slice(0, 3),
	};
}

const total = (cells: DayCell[]) => cells.reduce((sum, c) => sum + c.count, 0);

export async function buildMonth(db: D1Database, month: string): Promise<MonthResponse | null> {
	const prev = monthBefore(month);
	const lastYear = yearBefore(month);
	const [cells, range] = await Promise.all([dayCells(db, [month, prev, lastYear]), dateRange(db)]);
	const current = cells.filter((c) => c.month === month);
	const previous = cells.filter((c) => c.month === prev);
	const yearAgo = cells.filter((c) => c.month === lastYear);
	if (current.length === 0 || range.last === null) return null;

	const sum = total(current);
	const through = monthTotals(current).through.get(month) ?? month;
	const partial = isPartial(month, through, range.last.slice(0, 7));
	const groups = new Map<string, number>();
	const weekdays = new Map<number, number>();
	const days = new Map<string, number>();
	for (const cell of current) {
		addTo(groups, cell.group, cell.count);
		addTo(weekdays, cell.weekday, cell.count);
		addTo(days, cell.date, cell.count);
	}

	const end = Number((partial ? through : lastDay(month)).slice(8));
	// A partial month is compared over the same days of the other month, never with a whole one.
	const throughDay = partial ? end : null;
	const sameDays = (cells: DayCell[]) =>
		throughDay === null ? cells : cells.filter((c) => Number(c.date.slice(8)) <= throughDay);
	const before = sameDays(previous);
	const yearBack = sameDays(yearAgo);
	const byDay: DayCount[] = [];
	for (let d = 1; d <= end; d++) {
		const date = `${month}-${String(d).padStart(2, "0")}`;
		byDay.push({ date, count: days.get(date) ?? 0 });
	}
	const busiestDay = byDay.reduce((best, day) => (day.count > best.count ? day : best));

	return {
		month,
		total: sum,
		partial,
		through,
		byGroup: byGroup(groups),
		topClassifications: byClassification(countClassifications(current).values()).slice(0, 10),
		byWeekday: byWeekday(weekdays),
		byDay,
		busiestDay,
		previousMonth:
			previous.length === 0
				? null
				: {
						month: prev,
						throughDay,
						total: total(before),
						change: sum - total(before),
						...changes(current, before),
					},
		sameMonthLastYear:
			yearAgo.length === 0
				? null
				: {
						month: lastYear,
						throughDay,
						total: total(yearBack),
						change: sum - total(yearBack),
					},
	};
}

const dataKey = (month: string) => `data:${month}`;

// Every month of a year that has reports, each with its reports in date order then id.
export async function buildYearData(db: D1Database, year: string): Promise<MonthData[]> {
	const { results } = await db
		.prepare(
			`SELECT month, id, date, classification, group_id AS "group", synopsis FROM records
WHERE month >= ?1 AND month <= ?2 ORDER BY date, id`,
		)
		.bind(`${year}-01`, `${year}-12`)
		.all<ReportRow & { month: string }>();
	const months = new Map<string, ReportRow[]>();
	for (const { month, ...report } of results) {
		const list = months.get(month) ?? [];
		list.push(report);
		months.set(month, list);
	}
	return [...months]
		.sort(([a], [b]) => byText(a, b))
		.map(([month, reports]) => ({ month, reports }));
}

export type StoredYear = { json: string; version: string };

// The key that marks a year as built: its text is empty, so a year with no reports is stored too.
const yearKey = (year: string) => dataKey(`${year}-00`);

// A year's YearData as JSON text, joined from its stored month documents without parsing them.
// A year's documents are always built together under its year key, so a fresh year key means
// they are all fresh; when it is not, the year is built and stored. `version` is the time the
// data last changed.
export async function getYearData(
	db: D1Database,
	year: string,
	now: () => string,
): Promise<StoredYear | null> {
	// A key range reads only the documents that exist; a list of keys probes each one.
	const { results } = await db
		.prepare("SELECT key, json, built FROM snapshots WHERE key = ?1 OR (key >= ?2 AND key <= ?3)")
		.bind(DATA_CHANGED, yearKey(year), dataKey(`${year}-12`))
		.all<{ key: string; json: string; built: string }>();
	const changed = results.find((r) => r.key === DATA_CHANGED)?.built ?? "";
	const version = changed || "none";
	const built = results.find((r) => r.key === yearKey(year));
	let texts: string[];
	if (built && built.built > changed) {
		texts = results
			.filter((r) => r.key !== DATA_CHANGED && r.key !== yearKey(year) && r.built > changed)
			.sort((a, b) => byText(a.key, b.key))
			.map((r) => r.json);
	} else {
		const started = now();
		const months = await buildYearData(db, year);
		texts = months.map((m) => JSON.stringify(m));
		await db.batch([
			db.prepare(STORE).bind(yearKey(year), "", started),
			...months.map((m, i) => db.prepare(STORE).bind(dataKey(m.month), texts[i], started)),
		]);
	}
	if (texts.length === 0) return null;
	return { json: `{"year":${JSON.stringify(year)},"months":[${texts.join(",")}]}`, version };
}

export async function buildStatus(db: D1Database): Promise<StatusResponse> {
	const [times, files] = await Promise.all([runTimes(db), listSourceFiles(db)]);
	return {
		...times,
		files: files.map((f) => ({
			label: f.label,
			url: f.url,
			from: f.rangeFrom,
			to: f.rangeTo,
			firstDate: f.firstDate,
			lastDate: f.lastDate,
			newClassifications: f.newClassifications,
			possibleClassifications: f.possibleClassifications,
			markedDuplicates: f.markedDuplicates,
			statedTotal: f.statedTotal,
			status: f.status,
			lastRead: f.lastChecked,
		})),
	};
}

// The status changes with every check, not only with the data, so it has its own mark. The mark
// and the stamp both come from the database's clock, read in the same query.
export async function getStatus(db: D1Database): Promise<StatusResponse> {
	const { results } = await db
		.prepare(
			`SELECT key, json, built FROM snapshots WHERE key IN (?1, ?2)
UNION ALL SELECT 'now', NULL, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
		)
		.bind("status", STATUS_CHANGED)
		.all<{ key: string; json: string; built: string }>();
	const row = results.find((r) => r.key === "status");
	const changed = results.find((r) => r.key === STATUS_CHANGED)?.built ?? "";
	if (row && row.built > changed) return JSON.parse(row.json) as StatusResponse;
	const started = results.find((r) => r.key === "now")?.built ?? "";
	const status = await buildStatus(db);
	await db.prepare(STORE).bind("status", JSON.stringify(status), started).run();
	return status;
}
