import { existsSync, writeFileSync } from "node:fs";
import { recordKey } from "../src/ingest/identity";
import { compare, countKeys, mergeReports } from "../src/ingest/merge";
import type { ReportRecord } from "../src/ingest/types";
import { readReports } from "./read-reports";

const TEXT_DIR = "data/text";
const SNAPSHOT = "2025";
const SNAPSHOT_MONTHS = ["2026-01", "2026-02", "2026-03"];

if (!existsSync(TEXT_DIR)) {
	console.error(`Missing ${TEXT_DIR}; this script needs the local data folder.`);
	process.exit(1);
}

const { files } = readReports(TEXT_DIR);

const { records, summary } = mergeReports(files);
writeFileSync("data/dataset.json", `${JSON.stringify(records, null, "\t")}\n`);

const rowsRead = summary.files.reduce((sum, f) => sum + f.records, 0);
const lines: string[] = ["# Dataset summary", ""];
lines.push(`${rowsRead} rows read from ${files.length} files.`);
lines.push(
	`${records.length} records after merging. Each month comes from the newest file (by PDF ` +
		"creation time) that has rows in it.",
	"",
);

lines.push("## Records per source file", "");
lines.push("| File | Created | Rows | Used | Months supplied |", "|---|---|---:|---:|---|");
for (const f of summary.files) {
	const created = files.find((file) => file.name === f.name)?.created ?? "unknown";
	lines.push(
		`| ${f.name} | ${created} | ${f.records} | ${f.used} | ${f.months.join(", ") || "none"} |`,
	);
}
lines.push("");

lines.push("## Records per month and their source", "");
lines.push("| Month | Records | Source | Replaced |", "|---|---:|---|---|");
const perMonth = new Map(tally(records.map((r) => r.date.slice(0, 7))));
for (const m of summary.months) {
	lines.push(
		`| ${m.month} | ${perMonth.get(m.month) ?? 0} | ${m.source} | ${m.replaced.join(", ") || "none"} |`,
	);
}
lines.push("");

lines.push("## Rows out of place", "");
lines.push(
	"Rows dated outside their file's stated range, or after the file was made. They are not in the " +
		"dataset and do not decide which file supplies a month.",
	"",
);
if (summary.outOfPlace.length === 0) lines.push("(none)");
for (const { file, record, reason } of summary.outOfPlace) {
	lines.push(`- ${file}, ${reason}: ${show(record)}`);
}
lines.push("");

lines.push("## Most common classifications", "");
lines.push("| Classification | Records |", "|---|---:|");
for (const [name, count] of tally(records.map((r) => r.classification))
	.sort((a, b) => b[1] - a[1] || compare(a[0], b[0]))
	.slice(0, 20)) {
	lines.push(`| ${name || "(empty)"} | ${count} |`);
}
lines.push("");

lines.push("## Snapshot against monthly files", "");
lines.push(
	`\`${SNAPSHOT}.md\` is a 2026 year-to-date snapshot. For each month it covers, these are the rows ` +
		"that appear in one file and not the other. A row that looks like the same event with edited " +
		"text has the same date and classification as a row missing from the other side.",
	"",
);
const snapshot = files.find((f) => f.name === SNAPSHOT);
let snapshotOnlyTotal = 0;
let monthlyOnlyTotal = 0;
let editedTotal = 0;
for (const month of SNAPSHOT_MONTHS) {
	const monthly = files.find((f) => f.name === month);
	if (!snapshot || !monthly) {
		lines.push(`### ${month}`, "", "File missing.", "");
		continue;
	}
	const fromSnapshot = snapshot.records.filter((r) => r.date.startsWith(month));
	const snapshotOnly = difference(fromSnapshot, monthly.records);
	const monthlyOnly = difference(monthly.records, fromSnapshot);
	const edited = editedPairs(snapshotOnly, monthlyOnly);
	snapshotOnlyTotal += snapshotOnly.length;
	monthlyOnlyTotal += monthlyOnly.length;
	editedTotal += edited;
	lines.push(`### ${month}`, "");
	lines.push(`- Rows in ${SNAPSHOT}.md for ${month}: ${fromSnapshot.length}`);
	lines.push(`- Rows in ${month}.md: ${monthly.records.length}`);
	lines.push(`- In ${SNAPSHOT}.md but not in ${month}.md: ${snapshotOnly.length}`);
	lines.push(`- In ${month}.md but not in ${SNAPSHOT}.md: ${monthlyOnly.length}`);
	lines.push(`- Look like the same event with edited text: ${edited}`, "");
	listRows(`First ten in ${SNAPSHOT}.md only`, snapshotOnly);
	listRows(`First ten in ${month}.md only`, monthlyOnly);
}
lines.push("### January to March together", "");
lines.push(`- In ${SNAPSHOT}.md only: ${snapshotOnlyTotal}`);
lines.push(`- In the monthly files only: ${monthlyOnlyTotal}`);
lines.push(`- Look like the same event with edited text: ${editedTotal}`, "");

writeFileSync("data/dataset-summary.md", lines.join("\n"));
console.log(
	`${rowsRead} rows, ${records.length} records after merging. ` +
		`Out of place ${summary.outOfPlace.length}. Snapshot only ${snapshotOnlyTotal}, monthly only ${monthlyOnlyTotal}, edited ${editedTotal}.`,
);

function listRows(title: string, rows: ReportRecord[]): void {
	lines.push(`${title}:`, "");
	if (rows.length === 0) lines.push("(none)");
	for (const r of rows.slice(0, 10)) {
		lines.push(`- ${show(r)}`);
	}
	lines.push("");
}

function show(r: ReportRecord): string {
	return `${r.date} | ${r.classification || "(empty)"} | ${r.synopsis || "(empty)"}`;
}

function tally(values: string[]): [string, number][] {
	const counts = new Map<string, number>();
	for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
	return [...counts];
}

// Rows of `a` beyond what `b` has of the same key, in `a`'s order.
function difference(a: ReportRecord[], b: ReportRecord[]): ReportRecord[] {
	const left = new Map([...countKeys(b)].map(([key, { count }]) => [key, count]));
	const out: ReportRecord[] = [];
	for (const record of a) {
		const key = recordKey(record);
		const remaining = left.get(key) ?? 0;
		if (remaining > 0) left.set(key, remaining - 1);
		else out.push(record);
	}
	return out;
}

function editedPairs(a: ReportRecord[], b: ReportRecord[]): number {
	const event = (r: ReportRecord) => recordKey({ ...r, synopsis: "" });
	const left = new Map(tally(b.map(event)));
	let pairs = 0;
	for (const record of a) {
		const key = event(record);
		const remaining = left.get(key) ?? 0;
		if (remaining > 0) {
			left.set(key, remaining - 1);
			pairs++;
		}
	}
	return pairs;
}
