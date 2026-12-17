import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReportFile } from "../src/ingest/merge";
import { parseReport } from "../src/ingest/parse";
import type { NewClassification, PossibleClassification } from "../src/ingest/types";

export type ParsedFile = ReportFile & {
	statedTotal: number | null;
	newClassifications: NewClassification[];
	possibleClassifications: PossibleClassification[];
};

// Parses every converted report in `dir`. `nameOf` maps a local file name to the name the merge
// uses for it; problems are printed under the local name.
export function readReports(
	dir: string,
	nameOf: (local: string) => string = (local) => local,
): { files: ParsedFile[]; problems: number } {
	const files: ParsedFile[] = [];
	let problems = 0;
	for (const file of readdirSync(dir)
		.filter((f) => f.endsWith(".md"))
		.sort()) {
		const local = file.replace(/\.md$/, "");
		const parsed = parseReport(readFileSync(join(dir, file), "utf8"));
		for (const problem of parsed.problems) console.log(`${local}: ${problem}`);
		problems += parsed.problems.length;
		files.push({
			name: nameOf(local),
			created: parsed.created,
			range: parsed.range,
			records: parsed.records,
			statedTotal: parsed.statedTotal,
			newClassifications: parsed.newClassifications,
			possibleClassifications: parsed.possibleClassifications,
		});
	}
	return { files, problems };
}
