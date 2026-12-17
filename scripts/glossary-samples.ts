// Prints samples of the synopses under each classification, for editing web/src/data/glossary.json,
// and the share of a classification's synopses that match a pattern, for checking its figures.
//   pnpm tsx scripts/glossary-samples.ts [count] [seed] [CLASSIFICATION]
//   pnpm tsx scripts/glossary-samples.ts --share "CLASSIFICATION" "regex"
//   pnpm tsx scripts/glossary-samples.ts --check
import { existsSync, readFileSync } from "node:fs";
import type { ReportRecord } from "../src/ingest/types";

const DATASET = "data/dataset.json";
if (!existsSync(DATASET)) {
	console.error(`Missing ${DATASET}; run pnpm build-dataset first.`);
	process.exit(1);
}
const records: ReportRecord[] = JSON.parse(readFileSync(DATASET, "utf8"));
const byClass = new Map<string, ReportRecord[]>();
for (const r of records)
	byClass.set(r.classification, [...(byClass.get(r.classification) ?? []), r]);

const args = process.argv.slice(2);

function share(name: string, pattern: string): { hits: number; total: number; percent: number } {
	const rows = byClass.get(name) ?? [];
	const re = new RegExp(pattern, "i");
	const hits = rows.filter((r) => re.test(r.synopsis)).length;
	return { hits, total: rows.length, percent: rows.length === 0 ? 0 : (100 * hits) / rows.length };
}

if (args[0] === "--share") {
	const [, name = "", pattern = ""] = args;
	const { hits, total, percent } = share(name, pattern);
	console.log(`${name}: ${hits} of ${total} match /${pattern}/i (${percent.toFixed(1)}%)`);
	process.exit(0);
}

// Every figure the glossary states, with the pattern that counts it. A stated share must be within
// two points of the count; "more than" is a floor.
const CLAIMS: { name: string; pattern: string; stated: number; atLeast?: true }[] = [
	{ name: "TRAFFIC ACCIDENT", pattern: "two.vehicle|2 vehicle", stated: 50 },
	{
		name: "TRAFFIC ACCIDENT",
		pattern: "hit and run|hit-and-run|left the scene|fled the scene",
		stated: 100 / 7,
	},
	{ name: "PUBLIC SERVICE", pattern: "fingerprint", stated: 50 },
	{ name: "PUBLIC SERVICE", pattern: "notar", stated: 19 },
	{
		name: "PUBLIC SERVICE",
		pattern: "fingerprint|notar|\\bvin\\b|vehicle identification",
		stated: 75,
	},
	{ name: "SECURITY CHECK", pattern: "welfare", stated: 80 },
	{ name: "AGENCY ASSIST", pattern: "k9|k-9|canine|dog", stated: 100 / 6 },
	{ name: "ALARM", pattern: "fire alarm|smoke", stated: 20 },
	{ name: "DUI", pattern: "crash|accident|collision", stated: 20 },
	{ name: "OBSTRUCT JUSTICE", pattern: "order|no.contact|protection", stated: 200 / 3 },
	{
		name: "VEHICLE IMPOUND",
		pattern: "unpaid|outstanding (parking )?(citation|ticket)",
		stated: 75,
	},
	{ name: "LIQUOR LAW", pattern: "open container", stated: 50 },
	{ name: "WEAPONS OFFENSE", pattern: "discharg", stated: 50, atLeast: true },
	{ name: "ARSON", pattern: "detain|arrest|custody", stated: 50, atLeast: true },
	{
		name: "BURGLARY",
		pattern: "shoplift|store|from a business|walmart",
		stated: 100 / 3,
		atLeast: true,
	},
	{
		name: "MISCELLANEOUS",
		pattern: "found child|child (was )?found|child walking|without an adult",
		stated: 50,
		atLeast: true,
	},
];

// Exact counts, "all"/"only" claims and "n of the m" go out of date as reports arrive; shares and
// "most" or "fewer" do not.
const STALE =
	/\(\d|\b\d{1,3} (against|of|reports?)\b|\b(two|three|four|five|six|seven|eight|nine|ten) of the\b|\bthe (two|three|four|five|six|seven|eight|nine|ten) reports\b|\b(all|each) (are|is|of the|three|two)\b|\bonly in\b|\bused only\b|\b(twice|\w+ times)\b/i;

if (args[0] === "--check") {
	let wrong = 0;
	for (const claim of CLAIMS) {
		const { hits, total, percent } = share(claim.name, claim.pattern);
		const ok = claim.atLeast ? percent > claim.stated : Math.abs(percent - claim.stated) <= 2;
		if (!ok) wrong++;
		console.log(
			`${ok ? "ok  " : "WRONG"} ${claim.name}: ${hits} of ${total} (${percent.toFixed(1)}%), stated ${claim.atLeast ? "more than " : ""}${claim.stated.toFixed(1)}%`,
		);
	}
	// Under three reports a classification is not described.
	const glossary: { entries: { classification: string; summary: string; note?: string }[] } =
		JSON.parse(readFileSync("web/src/data/glossary.json", "utf8"));
	for (const e of glossary.entries) {
		const stale = [e.summary, e.note ?? ""].find((text) => STALE.test(text));
		if (stale !== undefined) {
			wrong++;
			console.log(`WRONG ${e.classification}: a count that will go stale in "${stale}"`);
		}
		const rare = (byClass.get(e.classification)?.length ?? 0) < 3;
		if (rare !== e.summary.startsWith("Too few")) {
			wrong++;
			console.log(
				`WRONG ${e.classification}: ${byClass.get(e.classification)?.length ?? 0} reports`,
			);
		}
	}
	process.exit(wrong === 0 ? 0 : 1);
}

const perClass = Number(args[0] ?? 12);
let seed = Number(args[1] ?? 1);
const only = args[2];

// A small seeded generator, so a sample can be read again.
function random(): number {
	seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
	return seed / 4294967296;
}

const names = [...byClass.keys()]
	.filter((name) => only === undefined || name === only)
	.sort((a, b) => (byClass.get(b)?.length ?? 0) - (byClass.get(a)?.length ?? 0));
for (const name of names) {
	const rows = byClass.get(name) ?? [];
	const years = new Map<string, number>();
	for (const r of rows) years.set(r.date.slice(0, 4), (years.get(r.date.slice(0, 4)) ?? 0) + 1);
	console.log(
		`\n## ${name || "(none)"}: ${rows.length} (${[...years].map((y) => y.join(" ")).join(", ")})`,
	);
	const pool = [...rows];
	const take = Math.min(perClass, pool.length);
	for (let i = 0; i < take; i++) {
		const [pick] = pool.splice(Math.floor(random() * pool.length), 1);
		if (pick) console.log(`- ${pick.date} ${pick.synopsis.slice(0, 220)}`);
	}
}
