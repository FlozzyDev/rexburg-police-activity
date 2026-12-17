import { DATA_CHANGED } from "../src/db/snapshots";
import { groupOf } from "../src/ingest/groups";
import type { MergedRecord } from "../src/ingest/merge";
import type { NewClassification, PossibleClassification } from "../src/ingest/types";

const ROWS_PER_INSERT = 50;

export type SeedMonth = {
	month: string;
	source: string;
	sourceCreated: string | null;
	setAside: number;
};

export type SeedFile = {
	url: string;
	label: string;
	sha256: string;
	created: string | null;
	rangeFrom: string | null;
	rangeTo: string | null;
	statedTotal: number | null;
	firstDate: string | null;
	lastDate: string | null;
	newClassifications: NewClassification[];
	possibleClassifications: PossibleClassification[];
	markedDuplicates: number;
	etag: string | null;
	lastModified: string | null;
};

export function sqlString(value: string): string {
	return `'${value.replaceAll("'", "''")}'`;
}

function sqlValue(value: string | number | null): string {
	if (value === null) return "NULL";
	return typeof value === "number" ? String(value) : sqlString(value);
}

function insert(table: string, columns: string[], rows: (string | number | null)[][]): string[] {
	const statements: string[] = [];
	for (let i = 0; i < rows.length; i += ROWS_PER_INSERT) {
		const values = rows
			.slice(i, i + ROWS_PER_INSERT)
			.map((row) => `(${row.map(sqlValue).join(", ")})`)
			.join(",\n");
		statements.push(`INSERT INTO ${table} (${columns.join(", ")}) VALUES\n${values};`);
	}
	return statements;
}

// Replaces the data tables with what the weekly job would have written for these files.
export function seedSql(
	records: MergedRecord[],
	months: SeedMonth[],
	files: SeedFile[],
	now: string,
): string {
	const statements = [
		"DELETE FROM records;",
		"DELETE FROM months;",
		"DELETE FROM source_files;",
		"DELETE FROM ingest_runs;",
		"DELETE FROM snapshots;",
		`INSERT INTO snapshots (key, json, built) VALUES (${sqlString(DATA_CHANGED)}, 'null', ${sqlString(now)});`,
		...insert(
			"records",
			["id", "date", "month", "classification", "group_id", "synopsis", "source_file"],
			records.map((r) => [
				r.id,
				r.date,
				r.date.slice(0, 7),
				r.classification,
				groupOf(r.classification),
				r.synopsis,
				r.source,
			]),
		),
		...insert(
			"months",
			["month", "source_file", "source_created", "set_aside"],
			months.map((m) => [m.month, m.source, m.sourceCreated, m.setAside]),
		),
		...insert(
			"source_files",
			[
				"url",
				"label",
				"etag",
				"last_modified",
				"sha256",
				"created",
				"range_from",
				"range_to",
				"stated_total",
				"r2_key",
				"first_seen",
				"last_checked",
				"status",
				"first_date",
				"last_date",
				"new_classifications",
				"possible_classifications",
				"marked_duplicates",
			],
			files.map((f) => [
				f.url,
				f.label,
				f.etag,
				f.lastModified,
				f.sha256,
				f.created,
				f.rangeFrom,
				f.rangeTo,
				f.statedTotal,
				`reports/${f.sha256}.pdf`,
				now,
				now,
				"ok",
				f.firstDate,
				f.lastDate,
				JSON.stringify(f.newClassifications),
				JSON.stringify(f.possibleClassifications),
				f.markedDuplicates,
			]),
		),
	];
	return `${statements.join("\n")}\n`;
}
