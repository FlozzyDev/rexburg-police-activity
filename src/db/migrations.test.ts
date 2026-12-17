import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import before from "../../test/fixtures/groups-before-023.json?raw";
import wordings from "../../test/fixtures/marked-duplicates.json?raw";
import { KNOWN_CLASSIFICATIONS } from "../ingest/classifications";
import { isMarkedDuplicate } from "../ingest/duplicates";
import { groupOf } from "../ingest/groups";
import type { ReportRecord } from "../ingest/types";
import { DATA_CHANGED } from "./snapshots";
import { STATUS_CHANGED } from "./store";

const db = env.DB;

// Every classification's group as it was stored before order 023 corrected the groups.
const OLD: Record<string, string> = JSON.parse(before);

async function storeUnderOldGroups() {
	const insert = db.prepare(
		`INSERT INTO records (id, date, month, classification, group_id, synopsis, source_file)
		VALUES (?1, '2026-01-02', '2026-01', ?2, ?3, '', 'test.pdf')`,
	);
	const names = ["", ...KNOWN_CLASSIFICATIONS];
	await db.batch(names.map((c, i) => insert.bind(`r${i}`, c, OLD[c] ?? "other")));
	await db.prepare("INSERT INTO snapshots (key, json, built) VALUES ('meta', '{}', 'x')").run();
}

// The migrations have already run on the empty database; 0004 runs again over the old rows.
async function correctGroups() {
	const migration = env.TEST_MIGRATIONS.find((m) => m.name.startsWith("0004"));
	expect(migration).toBeDefined();
	await db.batch((migration?.queries ?? []).map((q) => db.prepare(q)));
}

it("leaves every stored classification in the group groups.ts gives it", async () => {
	await storeUnderOldGroups();
	await correctGroups();
	const { results } = await db
		.prepare("SELECT classification, group_id FROM records")
		.all<{ classification: string; group_id: string }>();
	expect(results).toHaveLength(KNOWN_CLASSIFICATIONS.length + 1);
	const wrong = results.filter((r) => r.group_id !== groupOf(r.classification));
	expect(wrong).toEqual([]);
	// The fixture really is the old placement: something did move.
	expect(results.filter((r) => OLD[r.classification] !== r.group_id).length).toBeGreaterThan(0);
	expect(results.find((r) => r.classification === "SECURITY CHECK")?.group_id).toBe("welfare");
});

it("clears the stored documents and sets the change marks again", async () => {
	await storeUnderOldGroups();
	await correctGroups();
	const { results } = await db
		.prepare("SELECT key, built FROM snapshots ORDER BY key")
		.all<{ key: string; built: string }>();
	expect(results.map((r) => r.key)).toEqual([DATA_CHANGED, STATUS_CHANGED].sort());
	for (const r of results) expect(r.built).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
});

// 0005's backfill, run again over rows stored as they were before it.
it("backfills a file's dates only where its stored rows are all of its rows", async () => {
	const file = db.prepare(
		`INSERT INTO source_files (url, label, range_from, range_to, first_seen, last_checked, status)
		VALUES (?1, ?1, ?2, ?3, 'x', 'x', 'ok')`,
	);
	const row = db.prepare(
		`INSERT INTO records (id, date, month, classification, group_id, synopsis, source_file)
		VALUES (?1, ?2, substr(?2, 1, 7), 'THEFT', 'property', '', ?3)`,
	);
	const month = db.prepare("INSERT INTO months (month, source_file) VALUES (?1, ?2)");
	await db.batch([
		file.bind("year", "2026-01-01", "2026-12-31"),
		file.bind("march", "2026-03-01", "2026-03-31"),
		row.bind("a", "2026-01-05", "year"),
		row.bind("b", "2026-02-20", "year"),
		row.bind("c", "2026-03-02", "march"),
		row.bind("d", "2026-03-30", "march"),
		month.bind("2026-01", "year"),
		month.bind("2026-02", "year"),
		month.bind("2026-03", "march"),
	]);
	const migration = env.TEST_MIGRATIONS.find((m) => m.name.startsWith("0005"));
	const backfill = migration?.queries.filter((q) => q.includes("UPDATE source_files SET")) ?? [];
	expect(backfill).toHaveLength(1);
	await db.batch(backfill.map((q) => db.prepare(q)));
	const { results } = await db
		.prepare("SELECT url, first_date, last_date FROM source_files ORDER BY url")
		.all<{ url: string; first_date: string | null; last_date: string | null }>();
	expect(results).toEqual([
		{ url: "march", first_date: "2026-03-02", last_date: "2026-03-30" },
		// March is the March file's, so this file's own March rows are not in records.
		{ url: "year", first_date: null, last_date: null },
	]);
});

it("turns new classifications stored as plain names into uncertain ones with no count", async () => {
	await db
		.prepare(
			`INSERT INTO source_files (url, label, first_seen, last_checked, status, new_classifications)
		VALUES ('a', 'a', 'x', 'x', 'ok', '["PARKING COMPLAINT"]'), ('b', 'b', 'x', 'x', 'ok', '[]')`,
		)
		.run();
	const migration = env.TEST_MIGRATIONS.find((m) => m.name.startsWith("0006"));
	const update = migration?.queries.filter((q) => q.includes("UPDATE source_files SET")) ?? [];
	expect(update).toHaveLength(1);
	await db.batch(update.map((q) => db.prepare(q)));
	const { results } = await db
		.prepare("SELECT url, new_classifications FROM source_files ORDER BY url")
		.all<{ url: string; new_classifications: string }>();
	expect(results.map((r) => [r.url, JSON.parse(r.new_classifications)])).toEqual([
		["a", [{ name: "PARKING COMPLAINT", rows: 0, uncertain: true }]],
		["b", []],
	]);
});

// 0007 runs again over rows stored before it, with every real wording of a marked duplicate.
it("removes exactly the stored rows the TypeScript rule sets aside, and counts them", async () => {
	const { setAside, kept }: { setAside: ReportRecord[]; kept: ReportRecord[] } =
		JSON.parse(wordings);
	// A month that keeps a row beside its marked ones keeps its months row and its count.
	const july = {
		date: "2026-07-30",
		classification: "THEFT",
		synopsis: "Bicycle taken from a rack.",
	};
	const rows = [...setAside, ...kept, july];
	const insert = db.prepare(
		`INSERT INTO records (id, date, month, classification, group_id, synopsis, source_file)
		VALUES (?1, ?2, substr(?2, 1, 7), ?3, 'other', ?4, ?5)`,
	);
	const month = db.prepare(
		"INSERT INTO months (month, source_file) VALUES (?1, 'a') ON CONFLICT DO NOTHING",
	);
	await db.batch([
		db.prepare(`INSERT INTO source_files (url, label, first_seen, last_checked, status)
		VALUES ('a', 'a', 'x', 'x', 'ok'), ('b', 'b', 'x', 'x', 'ok')`),
		db.prepare("INSERT INTO snapshots (key, json, built) VALUES ('meta', '{}', 'x')"),
		...rows.map((r, i) => insert.bind(`r${i}`, r.date, r.classification, r.synopsis, "a")),
		...rows.map((r) => month.bind(r.date.slice(0, 7))),
	]);
	const migration = env.TEST_MIGRATIONS.find((m) => m.name.startsWith("0007"));
	const queries = migration?.queries.filter((q) => !q.includes("ALTER TABLE")) ?? [];
	expect(queries.length).toBeGreaterThan(3);
	await db.batch(queries.map((q) => db.prepare(q)));

	const { results: left } = await db
		.prepare("SELECT date, classification, synopsis FROM records ORDER BY id")
		.all<ReportRecord>();
	const expected = rows.filter((r) => !isMarkedDuplicate(r));
	expect(left.map((r) => r.synopsis).sort()).toEqual(expected.map((r) => r.synopsis).sort());
	expect(left).toHaveLength(kept.length + 1);

	const files = await db
		.prepare("SELECT url, marked_duplicates FROM source_files ORDER BY url")
		.all<{ url: string; marked_duplicates: number }>();
	expect(files.results).toEqual([
		{ url: "a", marked_duplicates: setAside.length },
		{ url: "b", marked_duplicates: 0 },
	]);
	const months = await db
		.prepare("SELECT month, set_aside FROM months ORDER BY month")
		.all<{ month: string; set_aside: number }>();
	const byMonth = new Map<string, number>();
	for (const r of setAside)
		byMonth.set(r.date.slice(0, 7), (byMonth.get(r.date.slice(0, 7)) ?? 0) + 1);
	const stillHeld = new Set([...kept, july].map((r) => r.date.slice(0, 7)));
	expect(months.results).toEqual(
		[...stillHeld].sort().map((m) => ({ month: m, set_aside: byMonth.get(m) ?? 0 })),
	);
	expect(byMonth.get("2026-07")).toBeGreaterThan(1);
	// A month left with no records loses its months row.
	expect([...byMonth.keys()].some((m) => !stillHeld.has(m))).toBe(true);

	const { results: marks } = await db
		.prepare("SELECT key FROM snapshots ORDER BY key")
		.all<{ key: string }>();
	expect(marks.map((r) => r.key)).toEqual([DATA_CHANGED, STATUS_CHANGED].sort());
});
