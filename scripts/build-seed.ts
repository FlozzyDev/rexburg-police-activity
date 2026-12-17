import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { keptDates, mergeReports } from "../src/ingest/merge";
import { readReports } from "./read-reports";
import { type SeedFile, seedSql } from "./seed-sql";

// `--sample` builds from the one month of converter text kept in the repository, for a clone
// without the local data folder; it has no PDF, so the text's hash stands in for the file's.
const sample = process.argv.includes("--sample");
const TEXT_DIR = sample ? "test/fixtures/sample" : "data/text";
const PDF_DIR = "data/pdfs";
const OUT = sample ? ".wrangler/sample-seed.sql" : "data/seed.sql";

type Source = { name: string; url: string; label: string; etag?: string; lastModified?: string };

if (!existsSync(TEXT_DIR) || (!sample && !existsSync(PDF_DIR))) {
	console.error(`Missing ${TEXT_DIR} or ${PDF_DIR}; this script needs the local data folder.`);
	process.exit(1);
}

const sources: Source[] = (
	JSON.parse(readFileSync("scripts/seed-sources.json", "utf8")) as Source[]
).filter((s) => !sample || existsSync(`${TEXT_DIR}/${s.name}.md`));
const empty = sources.filter((s) => !s.url || !s.label).map((s) => s.name);
if (empty.length > 0) {
	console.error(`scripts/seed-sources.json has no url or label for: ${empty.join(", ")}`);
	process.exit(1);
}
const urlOf = new Map(sources.map((s) => [s.name, s.url]));

const { files, problems } = readReports(TEXT_DIR, (local) => {
	const url = urlOf.get(local);
	if (!url) throw new Error(`${local} is not in scripts/seed-sources.json`);
	return url;
});
if (problems > 0) {
	console.error(`${problems} parser problems; not writing ${OUT}`);
	process.exit(1);
}
if (files.length !== sources.length) {
	console.error(`${files.length} text files but ${sources.length} sources; not writing ${OUT}`);
	process.exit(1);
}

const { records, summary } = mergeReports(files);
const created = new Map(files.map((f) => [f.name, f.created]));
const seedFiles: SeedFile[] = sources.map((s) => {
	const file = files.find((f) => f.name === s.url);
	if (!file) throw new Error(`No text for ${s.name}`);
	const dates = keptDates(file);
	return {
		url: s.url,
		label: s.label,
		sha256: createHash("sha256")
			.update(readFileSync(sample ? `${TEXT_DIR}/${s.name}.md` : `${PDF_DIR}/${s.name}.pdf`))
			.digest("hex"),
		created: file.created,
		rangeFrom: file.range?.from ?? null,
		rangeTo: file.range?.to ?? null,
		statedTotal: file.statedTotal,
		firstDate: dates?.first ?? null,
		lastDate: dates?.last ?? null,
		newClassifications: file.newClassifications,
		possibleClassifications: file.possibleClassifications,
		markedDuplicates: summary.files.find((f) => f.name === s.url)?.setAside ?? 0,
		etag: s.etag ?? null,
		lastModified: s.lastModified ?? null,
	};
});
const months = summary.months.map((m) => ({
	month: m.month,
	source: m.source,
	sourceCreated: created.get(m.source) ?? null,
	setAside: m.setAside,
}));

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, seedSql(records, months, seedFiles, new Date().toISOString()));
console.log(
	`${OUT}: ${records.length} records, ${months.length} months, ${seedFiles.length} files`,
);
