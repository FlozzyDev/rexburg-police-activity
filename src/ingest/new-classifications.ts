import type { NewClassification, PossibleClassification, ReportRecord } from "./types";

// The known list catches a column read wrongly; a value of this shape on a real date is taken as a
// classification the department has added, so one new name does not stop every later file.
const NAME_MAX = 40;
const SENTENCE_PUNCTUATION = /[.,;:!?"]/;
// More new names than this in one file is more likely a misread than a department change.
export const MOST_NEW = 3;
// A name seen fewer times than this cannot be told apart from a name with a synopsis's first
// words on it.
const SURE_ROWS = 3;

export function looksLikeClassification(value: string): boolean {
	return (
		value.length > 0 &&
		value.length <= NAME_MAX &&
		!/[a-z]/.test(value) &&
		!SENTENCE_PUNCTUATION.test(value)
	);
}

export function isCalendarDate(date: string): boolean {
	const [y, m, d] = date.split("-").map(Number);
	if (!y || !m || !d || m > 12) return false;
	const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
	const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1] ?? 0;
	return d <= days;
}

export function isUpperWord(word: string): boolean {
	return /[A-Z]/.test(word) && !/[a-z]/.test(word);
}

// The longest other name that is a whole-word start of `name`.
function shorterName(name: string, names: readonly string[]): string | null {
	let best: string | null = null;
	for (const other of names) {
		if (
			other !== name &&
			name.startsWith(`${other} `) &&
			(best === null || other.length > best.length)
		)
			best = other;
	}
	return best;
}

// Where one new name begins another ("AGENCY ASSIST" and "AGENCY ASSIST K9"), the longer one is the
// shorter name with a synopsis that opens in capitals: its extra words go back to the synopsis.
// Repeated until no new name begins another. Changes the rows in place.
export function resolvePrefixes(fresh: ReadonlySet<ReportRecord>): void {
	for (let changed = true; changed; ) {
		changed = false;
		const names = [...new Set([...fresh].map((r) => r.classification))];
		for (const record of fresh) {
			const shorter = shorterName(record.classification, names);
			if (!shorter) continue;
			const extra = record.classification.slice(shorter.length + 1);
			record.classification = shorter;
			record.synopsis = `${extra} ${record.synopsis}`.trim();
			changed = true;
		}
	}
}

// Uncertain: too few rows to show the name is whole, or it ends in a token that is often the
// start of a synopsis (one or two characters, or one with a digit: "A", "K9").
export function isUncertain(name: string, rows: number): boolean {
	return rows < SURE_ROWS || endsLikeSynopsis(name);
}

function endsLikeSynopsis(name: string): boolean {
	const last = name.split(" ").at(-1) ?? "";
	return last.length <= 2 || /\d/.test(last);
}

// The run of capitalized words a synopsis opens with, read the way parse.ts reads a classification
// off a row (a last one-letter word is the synopsis's "A").
function openingRun(synopsis: string): string {
	const words = synopsis.split(" ");
	let n = 0;
	while (n < words.length && isUpperWord(words[n] ?? "")) n++;
	if (n > 1 && n < words.length && (words[n - 1] ?? "").length === 1) n--;
	return words.slice(0, n).join(" ");
}

// Rows of one known classification whose synopses open with the same capitalized words may be a
// longer classification the known list cuts short ("FRAUD" and "IDENTITY ..."). A note only.
// A run whose words all also open synopses under another classification in the file (RPD), or
// that ends the way an uncertain name does ("A", "K9"), is the department's writing, not a name.
export function possibleNames(
	records: readonly ReportRecord[],
	fresh: ReadonlySet<ReportRecord>,
): PossibleClassification[] {
	const runs = new Map<string, Map<string, number>>();
	const openers = new Map<string, Set<string>>();
	for (const r of records) {
		if (fresh.has(r) || r.classification === "") continue;
		const run = openingRun(r.synopsis);
		if (!run || endsLikeSynopsis(run) || !looksLikeClassification(`${r.classification} ${run}`))
			continue;
		const counts = runs.get(r.classification) ?? new Map<string, number>();
		counts.set(run, (counts.get(run) ?? 0) + 1);
		runs.set(r.classification, counts);
		for (const word of run.split(" ")) {
			const under = openers.get(word) ?? new Set<string>();
			under.add(r.classification);
			openers.set(word, under);
		}
	}
	const out: PossibleClassification[] = [];
	for (const [classification, counts] of runs) {
		for (const [run, rows] of counts) {
			if (rows < SURE_ROWS) continue;
			const shared = run.split(" ").every((w) => (openers.get(w)?.size ?? 0) > 1);
			if (!shared) out.push({ name: `${classification} ${run}`, rows });
		}
	}
	return out;
}

export type Settled = {
	problems: string[];
	notes: string[];
	newClassifications: NewClassification[];
	possibleClassifications: PossibleClassification[];
};

// The new names once the rows are all read: resolved against each other, counted, and capped.
export function settleNew(
	records: readonly ReportRecord[],
	fresh: ReadonlySet<ReportRecord>,
): Settled {
	resolvePrefixes(fresh);
	const rows = new Map<string, number>();
	for (const r of fresh) rows.set(r.classification, (rows.get(r.classification) ?? 0) + 1);
	const newClassifications = [...rows].map(([name, n]) => ({
		name,
		rows: n,
		uncertain: isUncertain(name, n),
	}));
	const possibleClassifications = possibleNames(records, fresh);
	const problems =
		newClassifications.length > MOST_NEW
			? [
					`${newClassifications.length} new classifications, more than ${MOST_NEW}: ${newClassifications.map((c) => `"${c.name}"`).join(", ")}`,
				]
			: [];
	const notes = [
		...newClassifications.map(
			(c) =>
				`New classification "${c.name}", ${c.rows} ${c.rows === 1 ? "row" : "rows"}, put in Other${c.uncertain ? "; the name may be incomplete" : ""}`,
		),
		...possibleClassifications.map((p) => `possible new classification ${p.name}, ${p.rows} rows`),
	];
	return { problems, notes, newClassifications, possibleClassifications };
}
