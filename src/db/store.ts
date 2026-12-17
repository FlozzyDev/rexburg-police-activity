import { groupOf } from "../ingest/groups";
import { recordId, recordKey } from "../ingest/identity";
import type { NewClassification, PossibleClassification, ReportRecord } from "../ingest/types";

export type MonthSource = { sourceFile: string; sourceCreated: string | null };

export type SourceFile = {
	url: string;
	label: string;
	etag: string | null;
	lastModified: string | null;
	sha256: string | null;
	created: string | null;
	rangeFrom: string | null;
	rangeTo: string | null;
	statedTotal: number | null;
	// The first and last dates of the rows the file keeps; null when not known.
	firstDate: string | null;
	lastDate: string | null;
	// Classifications it brought that were not in the known list.
	newClassifications: NewClassification[];
	possibleClassifications: PossibleClassification[];
	// Rows in place that the department marked as duplicates; they are not stored.
	markedDuplicates: number;
	r2Key: string | null;
	firstSeen: string;
	lastChecked: string;
	status: string;
};

export type RunOutcome = "ok" | "nothing new" | "refused" | "failed";

export type RunResult = {
	finished: string;
	outcome: RunOutcome;
	added: number;
	removed: number;
	problems: string[];
	// Worth knowing about an accepted file, never a reason it failed.
	notes: string[];
};

export type IngestRun = {
	id: number;
	started: string;
	finished: string | null;
	outcome: RunOutcome | null;
	fileUrl: string | null;
	added: number;
	removed: number;
	problems: string[];
	// Worth knowing about an accepted file, never a reason it failed.
	notes: string[];
};

export async function getMonths(db: D1Database): Promise<Map<string, MonthSource>> {
	const { results } = await db
		.prepare("SELECT month, source_file, source_created FROM months")
		.all<{ month: string; source_file: string; source_created: string | null }>();
	return new Map(
		results.map((r) => [r.month, { sourceFile: r.source_file, sourceCreated: r.source_created }]),
	);
}

// Whether any month from first to last (YYYY-MM, both included) has reports: one indexed lookup.
export async function hasMonths(db: D1Database, first: string, last: string): Promise<boolean> {
	const row = await db
		.prepare("SELECT 1 AS found FROM months WHERE month >= ?1 AND month <= ?2 LIMIT 1")
		.bind(first, last)
		.first<{ found: number }>();
	return row !== null;
}

type RecordRow = {
	id: string;
	date: string;
	classification: string;
	group: string;
	synopsis: string;
};

function recordRows(records: ReportRecord[]): RecordRow[] {
	const occurrences = new Map<string, number>();
	return records.map((record) => {
		const key = recordKey(record);
		const occurrence = (occurrences.get(key) ?? 0) + 1;
		occurrences.set(key, occurrence);
		return {
			id: recordId(record, occurrence),
			date: record.date,
			classification: record.classification,
			group: groupOf(record.classification),
			synopsis: record.synopsis,
		};
	});
}

const INSERT_MONTH = `INSERT INTO records (id, date, month, classification, group_id, synopsis, source_file)
SELECT json_extract(value, '$.id'), json_extract(value, '$.date'), ?2,
	json_extract(value, '$.classification'), json_extract(value, '$.group'),
	json_extract(value, '$.synopsis'), ?3
FROM json_each(?1)`;

const UPSERT_MONTH = `INSERT INTO months (month, source_file, source_created, set_aside)
VALUES (?1, ?2, ?3, ?4)
ON CONFLICT (month) DO UPDATE SET source_file = excluded.source_file,
	source_created = excluded.source_created, set_aside = excluded.set_aside`;

export async function replaceMonths(
	db: D1Database,
	file: { name: string; created: string | null },
	months: Map<string, ReportRecord[]>,
	setAside: Map<string, number> = new Map(),
): Promise<{ added: number; removed: number }> {
	if (months.size === 0) return { added: 0, removed: 0 };
	const names = [...months.keys()];
	const { results: before } = await db
		.prepare("SELECT id FROM records WHERE month IN (SELECT value FROM json_each(?1))")
		.bind(JSON.stringify(names))
		.all<{ id: string }>();
	const oldIds = new Set(before.map((r) => r.id));

	const newIds = new Set<string>();
	const statements: D1PreparedStatement[] = [];
	for (const [month, records] of months) {
		const rows = recordRows(records);
		for (const row of rows) newIds.add(row.id);
		statements.push(db.prepare("DELETE FROM records WHERE month = ?1").bind(month));
		// A months row always has records, so a stored document is never empty for lack of them.
		if (rows.length === 0)
			statements.push(db.prepare("DELETE FROM months WHERE month = ?1").bind(month));
		else
			statements.push(
				db.prepare(INSERT_MONTH).bind(JSON.stringify(rows), month, file.name),
				db.prepare(UPSERT_MONTH).bind(month, file.name, file.created, setAside.get(month) ?? 0),
			);
	}
	await db.batch(statements);

	let added = 0;
	for (const id of newIds) if (!oldIds.has(id)) added++;
	let removed = 0;
	for (const id of oldIds) if (!newIds.has(id)) removed++;
	return { added, removed };
}

export const STATUS_CHANGED = "status:changed";

// Every write to the runs or the source files moves this mark, so the stored status is rebuilt.
// It uses the database's clock, the same ISO form as the request time a document is stamped with.
export function markStatus(db: D1Database): D1PreparedStatement {
	return db
		.prepare(
			`INSERT INTO snapshots (key, json, built) VALUES (?1, 'null', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
ON CONFLICT (key) DO UPDATE SET built = excluded.built`,
		)
		.bind(STATUS_CHANGED);
}

type SourceFileRow = {
	url: string;
	label: string;
	etag: string | null;
	last_modified: string | null;
	sha256: string | null;
	created: string | null;
	range_from: string | null;
	range_to: string | null;
	stated_total: number | null;
	first_date: string | null;
	last_date: string | null;
	new_classifications: string;
	possible_classifications: string;
	marked_duplicates: number;
	r2_key: string | null;
	first_seen: string;
	last_checked: string;
	status: string;
};

function toSourceFile(r: SourceFileRow): SourceFile {
	return {
		url: r.url,
		label: r.label,
		etag: r.etag,
		lastModified: r.last_modified,
		sha256: r.sha256,
		created: r.created,
		rangeFrom: r.range_from,
		rangeTo: r.range_to,
		statedTotal: r.stated_total,
		firstDate: r.first_date,
		lastDate: r.last_date,
		newClassifications: JSON.parse(r.new_classifications) as NewClassification[],
		possibleClassifications: JSON.parse(r.possible_classifications) as PossibleClassification[],
		markedDuplicates: r.marked_duplicates,
		r2Key: r.r2_key,
		firstSeen: r.first_seen,
		lastChecked: r.last_checked,
		status: r.status,
	};
}

export async function getSourceFile(db: D1Database, url: string): Promise<SourceFile | null> {
	const row = await db
		.prepare("SELECT * FROM source_files WHERE url = ?1")
		.bind(url)
		.first<SourceFileRow>();
	return row ? toSourceFile(row) : null;
}

export async function listSourceFiles(db: D1Database): Promise<SourceFile[]> {
	const { results } = await db
		.prepare("SELECT * FROM source_files ORDER BY url")
		.all<SourceFileRow>();
	return results.map(toSourceFile);
}

// first_seen is kept from the first insert.
export async function upsertSourceFile(db: D1Database, row: SourceFile): Promise<void> {
	await db.batch([
		db
			.prepare(
				`INSERT INTO source_files (url, label, etag, last_modified, sha256, created, range_from,
	range_to, stated_total, r2_key, first_seen, last_checked, status, first_date, last_date,
	new_classifications, possible_classifications, marked_duplicates)
VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18)
ON CONFLICT (url) DO UPDATE SET label = excluded.label, etag = excluded.etag,
	last_modified = excluded.last_modified, sha256 = excluded.sha256, created = excluded.created,
	range_from = excluded.range_from, range_to = excluded.range_to,
	stated_total = excluded.stated_total, r2_key = excluded.r2_key,
	last_checked = excluded.last_checked, status = excluded.status,
	first_date = excluded.first_date, last_date = excluded.last_date,
	new_classifications = excluded.new_classifications,
	possible_classifications = excluded.possible_classifications,
	marked_duplicates = excluded.marked_duplicates`,
			)
			.bind(
				row.url,
				row.label,
				row.etag,
				row.lastModified,
				row.sha256,
				row.created,
				row.rangeFrom,
				row.rangeTo,
				row.statedTotal,
				row.r2Key,
				row.firstSeen,
				row.lastChecked,
				row.status,
				row.firstDate,
				row.lastDate,
				JSON.stringify(row.newClassifications),
				JSON.stringify(row.possibleClassifications),
				row.markedDuplicates,
			),
		markStatus(db),
	]);
}

export async function startRun(
	db: D1Database,
	run: { started: string; fileUrl: string | null },
): Promise<number> {
	const [inserted] = await db.batch<{ id: number }>([
		db
			.prepare("INSERT INTO ingest_runs (started, file_url) VALUES (?1, ?2) RETURNING id")
			.bind(run.started, run.fileUrl),
		markStatus(db),
	]);
	const row = inserted?.results[0];
	if (!row) throw new Error("ingest_runs insert returned no id");
	return row.id;
}

export async function finishRun(db: D1Database, id: number, run: RunResult): Promise<void> {
	await db.batch([
		db
			.prepare(
				`UPDATE ingest_runs SET finished = ?2, outcome = ?3, added = ?4, removed = ?5, problems = ?6,
	notes = ?7
WHERE id = ?1`,
			)
			.bind(
				id,
				run.finished,
				run.outcome,
				run.added,
				run.removed,
				JSON.stringify(run.problems),
				JSON.stringify(run.notes),
			),
		markStatus(db),
	]);
}

export async function logRun(
	db: D1Database,
	run: { started: string; fileUrl: string | null } & RunResult,
): Promise<void> {
	const id = await startRun(db, run);
	await finishRun(db, id, run);
}

// The outcome of the latest finished run for each file url.
export async function lastFileOutcomes(db: D1Database): Promise<Map<string, RunOutcome>> {
	const { results } = await db
		.prepare(
			`SELECT file_url, outcome FROM ingest_runs r
WHERE file_url IS NOT NULL AND outcome IS NOT NULL AND id = (
	SELECT max(id) FROM ingest_runs WHERE file_url = r.file_url AND outcome IS NOT NULL)`,
		)
		.all<{ file_url: string; outcome: RunOutcome }>();
	return new Map(results.map((r) => [r.file_url, r.outcome]));
}

// A check run has no file url; an ingest is an "ok" run for a file.
export async function runTimes(
	db: D1Database,
): Promise<{ lastCheck: string | null; lastIngest: string | null }> {
	const row = await db
		.prepare(
			`SELECT (SELECT max(started) FROM ingest_runs WHERE file_url IS NULL) AS last_check,
	(SELECT max(finished) FROM ingest_runs WHERE file_url IS NOT NULL AND outcome = 'ok') AS last_ingest`,
		)
		.first<{ last_check: string | null; last_ingest: string | null }>();
	return { lastCheck: row?.last_check ?? null, lastIngest: row?.last_ingest ?? null };
}

export async function latestRuns(db: D1Database, limit: number): Promise<IngestRun[]> {
	const { results } = await db
		.prepare(
			`SELECT id, started, finished, outcome, file_url, added, removed, problems, notes
FROM ingest_runs ORDER BY started DESC, id DESC LIMIT ?1`,
		)
		.bind(limit)
		.all<{
			id: number;
			started: string;
			finished: string | null;
			outcome: RunOutcome | null;
			file_url: string | null;
			added: number;
			removed: number;
			problems: string;
			notes: string;
		}>();
	return results.map((r) => ({
		id: r.id,
		started: r.started,
		finished: r.finished,
		outcome: r.outcome,
		fileUrl: r.file_url,
		added: r.added,
		removed: r.removed,
		problems: JSON.parse(r.problems) as string[],
		notes: JSON.parse(r.notes) as string[],
	}));
}

// The rows set aside as marked duplicates from the months that are stored, each counted once.
export async function setAsideTotal(db: D1Database): Promise<number> {
	const row = await db
		.prepare("SELECT coalesce(sum(set_aside), 0) AS total FROM months")
		.first<{ total: number }>();
	return row?.total ?? 0;
}

// The creation time of the newest report the data was read from.
export async function newestReport(db: D1Database): Promise<string | null> {
	const row = await db
		.prepare("SELECT max(created) AS created FROM source_files WHERE status = 'ok'")
		.first<{ created: string | null }>();
	return row?.created ?? null;
}
