import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { KNOWN_CLASSIFICATIONS } from "../src/ingest/classifications";
import { parseReport } from "../src/ingest/parse";

// What would happen if the department had just added a classification: each known name is left
// out in turn, every file that uses it is parsed again, and the records are compared with those
// from the full list (the name aside). Run with `tsx scripts/classification-drill.ts [dir]`.
const dir = process.argv[2] ?? "data/text";
const texts = readdirSync(dir)
	.filter((f) => f.endsWith(".md"))
	.sort()
	.map((f) => ({ file: f, text: readFileSync(join(dir, f), "utf8") }));

let same = 0;
const refusals: string[] = [];
const differ: string[] = [];
const notes: string[] = [];

for (const { file, text } of texts) {
	const full = parseReport(text);
	for (const p of full.possibleClassifications)
		notes.push(`${file}: possible ${p.name}, ${p.rows} rows`);
	for (const name of new Set(full.records.map((r) => r.classification))) {
		if (!name) continue;
		const known = KNOWN_CLASSIFICATIONS.filter((k) => k !== name);
		const parsed = parseReport(text, known);
		if (parsed.problems.length > 0) {
			refusals.push(`${file} without ${name}: ${parsed.problems[0]}`);
			continue;
		}
		const fresh = new Set(parsed.newClassifications.map((c) => c.name));
		const changed = full.records.flatMap((r, i) => {
			const got = parsed.records[i];
			const asRead = r.classification === name && got && fresh.has(got.classification);
			const match =
				got &&
				got.date === r.date &&
				got.synopsis === r.synopsis &&
				(asRead || got.classification === r.classification);
			return match ? [] : [`${r.date} ${r.classification} -> ${got?.classification ?? "missing"}`];
		});
		if (parsed.records.length !== full.records.length) changed.push("row count differs");
		if (changed.length === 0) same++;
		else {
			const marks = parsed.newClassifications
				.map((c) => `${c.name} (${c.rows}${c.uncertain ? ", uncertain" : ""})`)
				.join(", ");
			const possible = parsed.possibleClassifications
				.map((c) => `${c.name} (${c.rows})`)
				.join(", ");
			differ.push(
				`${file} without ${name}: new [${marks}] possible [${possible}]; ${changed.length} rows, e.g. ${changed[0]}`,
			);
		}
	}
}

console.log(
	`pairs ${same + refusals.length + differ.length}: same ${same}, refused ${refusals.length}, differ ${differ.length}`,
);
for (const r of refusals) console.log(`  refused: ${r}`);
for (const d of differ) console.log(`  differs: ${d}`);
console.log(`possible classifications with the full list: ${notes.length}`);
for (const n of notes) console.log(`  ${n}`);
