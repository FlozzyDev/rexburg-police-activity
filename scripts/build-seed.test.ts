import { describe, expect, it } from "vitest";
import type { MergedRecord } from "../src/ingest/merge";
import { type SeedFile, seedSql, sqlString } from "./seed-sql";

const record: MergedRecord = {
	id: "abc",
	date: "2026-01-02",
	classification: "THEFT",
	synopsis: 'Said "it\'s gone"\nand left',
	source: "local:a",
};
const months = [{ month: "2026-01", source: "local:a", sourceCreated: null, setAside: 2 }];
const files: SeedFile[] = [
	{
		url: "local:a",
		label: "a",
		sha256: "ff",
		created: null,
		rangeFrom: null,
		rangeTo: null,
		statedTotal: 1,
		firstDate: null,
		lastDate: null,
		newClassifications: [],
		possibleClassifications: [],
		markedDuplicates: 3,
		etag: '"e1"',
		lastModified: "Tue, 01 Dec 2026 14:50:32 GMT",
	},
];

describe("sqlString", () => {
	it("doubles single quotes and keeps a newline inside the literal", () => {
		expect(sqlString("it's\nhere")).toBe("'it''s\nhere'");
	});
});

describe("seedSql", () => {
	it("escapes a synopsis with quotes and a newline", () => {
		const sql = seedSql([record], months, files, "now");
		expect(sql).toContain("'Said \"it''s gone\"\nand left'");
	});

	it("gives the same SQL for the same input", () => {
		expect(seedSql([record], months, files, "now")).toBe(seedSql([record], months, files, "now"));
	});

	it("splits records into inserts of at most 50 rows", () => {
		const many = Array.from({ length: 120 }, (_, i) => ({ ...record, id: String(i) }));
		const sql = seedSql(many, months, files, "now");
		expect(sql.match(/INSERT INTO records/g)).toHaveLength(3);
	});

	it("writes the R2 key from the hash and starts by clearing the tables", () => {
		const sql = seedSql([record], months, files, "now");
		expect(sql).toContain("'reports/ff.pdf'");
		expect(sql.startsWith("DELETE FROM records;")).toBe(true);
	});

	it("throws the stored page documents away", () => {
		const sql = seedSql([record], months, files, "now");
		expect(sql).toContain("DELETE FROM snapshots;");
		expect(sql).toContain(
			"INSERT INTO snapshots (key, json, built) VALUES ('data:changed', 'null', 'now');",
		);
	});

	it("writes each file's validators, or NULL when it has none", () => {
		expect(seedSql([record], months, files, "now")).toContain(
			`('local:a', 'a', '"e1"', 'Tue, 01 Dec 2026 14:50:32 GMT', 'ff',`,
		);
		const bare = files.map((f) => ({ ...f, etag: null, lastModified: null }));
		expect(seedSql([record], months, bare, "now")).toContain("('local:a', 'a', NULL, NULL, 'ff',");
	});

	it("writes the rows set aside for each month and each file", () => {
		const sql = seedSql([record], months, files, "now");
		expect(sql).toContain("('2026-01', 'local:a', NULL, 2);");
		expect(sql).toMatch(/'\[\]', '\[\]', 3\);/);
	});
});
