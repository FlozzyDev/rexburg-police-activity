import { KNOWN_CLASSIFICATIONS } from "./classifications";
import {
	isCalendarDate,
	isUpperWord,
	looksLikeClassification,
	settleNew,
} from "./new-classifications";
import type { ParsedReport, ReportRecord } from "./types";

const HEADER_PIECES: readonly RegExp[] = [
	/^Daily Activity Report/,
	/^Date Reported BETWEEN '[^']*' AND '[^']*'/,
	/^Total Records:\s*\d+/,
	/^REXBURG POLICE DEPARTMENT/,
	/^25 EAST MAIN STREET/,
	/^REXBURG, IDAHO \d{5}(?:-\d+)?/,
	/^\(208\) 359-3008/,
	/^\(208\) 359-3009 FAX/,
	/^RPD@REXBURG\.ORG/,
	/^Primary Classification Synopsis/,
];

const FOOTER_PIECES: readonly RegExp[] = [
	/Page \d+\/\d+$/,
	/For more information about a specific item, contact the Rexburg Police Department at\s*208\.359\.3000$/,
];

const CONTENTS = /^## Contents[ \t]*$/m;
const PAGE_HEADING = /^### Page \d+[ \t]*$/m;
const RANGE = /Date Reported BETWEEN '(\d{1,2}\/\d{1,2}\/\d{4})' AND '(\d{1,2}\/\d{1,2}\/\d{4})'/;
const TOTAL = /Total Records:\s*(\d+)/;
const CREATED =
	/^- CreationDate=D:(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})([+-])(\d{2})'(\d{2})'/m;
// A row opens with an unpadded date followed by nothing or an upper-case letter; a synopsis line
// that happens to start with a date ("01/10/2024 in the skylight") does not.
const ROW_START = /^([1-9]\d?)\/([1-9]\d?)\/(\d{4})(?:\s+(?=[A-Z])|\s*$)/;
const GLUED_ROW = /(?<=[^\s\d/])[1-9]\d?\/[1-9]\d?\/\d{4} /;

// What one parse carries along: the known names longest first, the problems so far, and the rows
// whose classification is a new name.
type Reading = { byLength: string[]; problems: string[]; fresh: Set<ReportRecord> };

// `known` is the site's list; a script passes a shorter one to see how a new name is handled.
export function parseReport(
	text: string,
	known: readonly string[] = KNOWN_CLASSIFICATIONS,
): ParsedReport {
	const problems: string[] = [];
	const reading: Reading = {
		byLength: [...known].sort((a, b) => b.length - a.length),
		problems,
		fresh: new Set(),
	};
	const rangeMatch = RANGE.exec(text);
	const range =
		rangeMatch?.[1] && rangeMatch[2]
			? { from: isoDate(rangeMatch[1]), to: isoDate(rangeMatch[2]) }
			: null;
	const totalMatch = TOTAL.exec(text);
	const statedTotal = totalMatch?.[1] ? Number(totalMatch[1]) : null;
	const c = CREATED.exec(text);
	const created = c
		? `${c[1]}-${c[2]}-${c[3]}T${c[4]}:${c[5]}:${c[6]}${c[7]}${c[8]}:${c[9]}`
		: null;

	// Before "## Contents" are the converter's file name and the PDF metadata.
	const contents = CONTENTS.exec(text);
	const body = contents ? text.slice(contents.index + contents[0].length) : text;
	const records: ReportRecord[] = [];
	for (const page of body.split(PAGE_HEADING)) {
		const { orphan, rows } = splitRows(stripFooter(stripHeader(page)), reading);
		const first = rows[0] && toRecord(rows[0], reading);
		// Text above a page's first row belongs to that row when the row has no synopsis of its own
		// (the converter can put a row's date line below its synopsis); otherwise it continues the
		// previous page's last row.
		if (orphan) {
			const previous = records[records.length - 1];
			if (first && first.synopsis === "") first.synopsis = orphan;
			else if (previous) previous.synopsis = collapse(`${previous.synopsis} ${orphan}`);
			else problems.push(`Text before the first row: "${orphan}"`);
		}
		if (first) records.push(first);
		for (const row of rows.slice(1)) records.push(toRecord(row, reading));
	}

	if (statedTotal === null) problems.push("No stated total in the header");
	else if (records.length !== statedTotal)
		problems.push(`Parsed ${records.length} records but the header states ${statedTotal}`);
	const settled = settleNew(records, reading.fresh);
	problems.push(...settled.problems);
	return {
		created,
		range,
		statedTotal,
		records,
		problems,
		notes: settled.notes,
		newClassifications: settled.newClassifications,
		possibleClassifications: settled.possibleClassifications,
	};
}

type RawRow = { date: string; text: string };

function splitRows(page: string, reading: Reading): { orphan: string; rows: RawRow[] } {
	const orphan: string[] = [];
	const rows: { date: string; parts: string[] }[] = [];
	for (const line of page.split("\n").flatMap((l) => splitGluedRow(l, reading))) {
		const start = ROW_START.exec(line);
		const current = rows[rows.length - 1];
		if (start) {
			const date = `${start[3]}-${pad(start[1])}-${pad(start[2])}`;
			rows.push({ date, parts: [line.slice(start[0].length)] });
		} else if (current) current.parts.push(line);
		else orphan.push(line);
	}
	return {
		orphan: collapse(orphan.join(" ")),
		rows: rows.map((r) => ({ date: r.date, text: collapse(r.parts.join(" ")) })),
	};
}

// "...then left.12/6/2026 SUSPICIOUS Officers..." holds two rows on one line.
function splitGluedRow(line: string, reading: Reading): string[] {
	const out: string[] = [];
	let rest = line;
	for (let m = GLUED_ROW.exec(rest); m; m = GLUED_ROW.exec(rest)) {
		if (!matchKnown(rest.slice(m.index + m[0].length), reading)) break;
		out.push(rest.slice(0, m.index));
		rest = rest.slice(m.index);
	}
	out.push(rest);
	return out;
}

function matchKnown(text: string, reading: Reading): string | null {
	for (const known of reading.byLength) {
		if (text === known || text.startsWith(`${known} `)) return known;
	}
	return null;
}

function toRecord({ date, text }: RawRow, reading: Reading): ReportRecord {
	const known = matchKnown(text, reading);
	if (known) return { date, classification: known, synopsis: text.slice(known.length + 1) };
	const words = text.split(" ");
	let n = 0;
	while (n < words.length && isUpperWord(words[n] ?? "")) n++;
	if (n > 1 && n < words.length && (words[n - 1] ?? "").length === 1) n--;
	const classification = words.slice(0, n).join(" ");
	const record = { date, classification, synopsis: words.slice(n).join(" ") };
	if (classification && looksLikeClassification(classification) && isCalendarDate(date))
		reading.fresh.add(record);
	else if (classification)
		reading.problems.push(`Unknown classification "${classification}" on ${date}`);
	return record;
}

function stripHeader(page: string): string {
	let rest = page.trimStart();
	for (let matched = true; matched; ) {
		matched = false;
		for (const piece of HEADER_PIECES) {
			const m = piece.exec(rest);
			if (m) {
				rest = rest.slice(m[0].length).trimStart();
				matched = true;
			}
		}
	}
	return rest;
}

function stripFooter(page: string): string {
	let rest = page.trimEnd();
	for (let matched = true; matched; ) {
		matched = false;
		for (const piece of FOOTER_PIECES) {
			const m = piece.exec(rest);
			if (m) {
				rest = rest.slice(0, m.index).trimEnd();
				matched = true;
			}
		}
	}
	return rest;
}

function collapse(s: string): string {
	return s.replace(/\s+/g, " ").trim();
}

function pad(n: string | undefined): string {
	return (n ?? "").padStart(2, "0");
}

function isoDate(mdy: string): string {
	const [m, d, y] = mdy.split("/");
	return `${y}-${pad(m)}-${pad(d)}`;
}
