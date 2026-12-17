import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseReport } from "../src/ingest/parse";
import type { ReportRecord } from "../src/ingest/types";

type Oracle = { statedTotal: number | null; records: ReportRecord[] };

const TEXT_DIR = "data/text";
const ORACLE_DIR = "data/oracle";

if (!existsSync(TEXT_DIR) || !existsSync(ORACLE_DIR)) {
	console.error(`Missing ${TEXT_DIR} or ${ORACLE_DIR}; this script needs the local data folder.`);
	process.exit(1);
}

const files = readdirSync(TEXT_DIR)
	.filter((f) => f.endsWith(".md"))
	.sort();
let failed = 0;
let rows = 0;

for (const file of files) {
	const name = file.replace(/\.md$/, "");
	const text = readFileSync(join(TEXT_DIR, file), "utf8");
	const oraclePath = join(ORACLE_DIR, `${name}.json`);
	if (!existsSync(oraclePath)) {
		console.log(`${name}: no reference file`);
		failed++;
		continue;
	}
	const oracle = JSON.parse(readFileSync(oraclePath, "utf8")) as Oracle;

	const started = performance.now();
	const parsed = parseReport(text);
	const ms = performance.now() - started;

	const diffs: number[] = [];
	const length = Math.max(parsed.records.length, oracle.records.length);
	for (let i = 0; i < length; i++) {
		if (!sameRecord(parsed.records[i], oracle.records[i])) diffs.push(i);
	}
	const totalOk = parsed.statedTotal === oracle.statedTotal;
	if (diffs.length > 0 || !totalOk) failed++;
	rows += parsed.records.length;

	console.log(
		`${name}: stated ${parsed.statedTotal} (reference ${oracle.statedTotal}), parsed ${parsed.records.length}, ` +
			`reference ${oracle.records.length}, differing ${diffs.length}, ${ms.toFixed(2)} ms`,
	);
	for (const i of diffs.slice(0, 5)) {
		console.log(`  row ${i}`);
		console.log(`    reference: ${show(oracle.records[i])}`);
		console.log(`    parsed:    ${show(parsed.records[i])}`);
	}
}

console.log(`${files.length} files, ${rows} rows, ${failed} with differences`);
process.exit(failed > 0 ? 1 : 0);

function sameRecord(a: ReportRecord | undefined, b: ReportRecord | undefined): boolean {
	return (
		a !== undefined &&
		b !== undefined &&
		a.date === b.date &&
		a.classification === b.classification &&
		a.synopsis === b.synopsis
	);
}

function show(r: ReportRecord | undefined): string {
	return r ? `${r.date} | ${r.classification} | ${r.synopsis}` : "(none)";
}
