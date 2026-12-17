import { isMarkedDuplicate } from "./duplicates";
import { recordId, recordKey } from "./identity";
import type { ReportRecord } from "./types";

export type ReportFile = {
	name: string;
	created: string | null;
	range: { from: string; to: string } | null;
	records: ReportRecord[];
};

export type OutOfPlace = {
	file: string;
	record: ReportRecord;
	reason: "outside range" | "after file was made";
};

export type MergedRecord = ReportRecord & { id: string; source: string };

export type MergeSummary = {
	// `setAside` counts the rows in place that the department marked as duplicates.
	files: { name: string; records: number; used: number; setAside: number; months: string[] }[];
	// `setAside` counts the marked rows of the month in its source.
	months: { month: string; source: string; replaced: string[]; setAside: number }[];
	outOfPlace: OutOfPlace[];
};

export type KeyCount = { record: ReportRecord; count: number };

export function countKeys(records: ReportRecord[]): Map<string, KeyCount> {
	const counts = new Map<string, KeyCount>();
	for (const record of records) {
		const key = recordKey(record);
		const entry = counts.get(key);
		if (entry) entry.count++;
		else counts.set(key, { record, count: 1 });
	}
	return counts;
}

// Each calendar month comes from the newest file that has rows in it: files are revisions of the
// same records, so taking rows from two of them would count events twice. A row dated outside its
// file's range or after the file was made is set aside, so one mis-dated row cannot claim a month,
// and so is a row the department marked as a duplicate.
export function mergeReports(files: ReportFile[]): {
	records: MergedRecord[];
	summary: MergeSummary;
} {
	const outOfPlace: OutOfPlace[] = [];
	const placed = new Map<string, ReportRecord[]>();
	const marked = new Map<string, Map<string, number>>();
	for (const file of [...files].sort((a, b) => compare(a.name, b.name))) {
		const kept: ReportRecord[] = [];
		const byMonth = new Map<string, number>();
		for (const record of file.records) {
			const reason = misplacement(file, record);
			if (reason) outOfPlace.push({ file: file.name, record, reason });
			else if (isMarkedDuplicate(record)) addOne(byMonth, monthOf(record.date));
			else kept.push(record);
		}
		placed.set(file.name, kept);
		marked.set(file.name, byMonth);
	}

	const oldestFirst = [...files].sort(byAge);

	const holders = new Map<string, string[]>();
	for (const file of oldestFirst) {
		const rows = placed.get(file.name) ?? [];
		for (const month of new Set(rows.map((r) => monthOf(r.date)))) {
			const names = holders.get(month);
			if (names) names.push(file.name);
			else holders.set(month, [file.name]);
		}
	}
	const months = [...holders]
		.map(([month, names]) => ({
			month,
			source: names[names.length - 1] ?? "",
			replaced: names.slice(0, -1).sort(compare),
			setAside: marked.get(names[names.length - 1] ?? "")?.get(month) ?? 0,
		}))
		.sort((a, b) => compare(a.month, b.month));
	const winner = new Map(months.map((m) => [m.month, m.source]));

	const records: MergedRecord[] = [];
	const summaryFiles = files.map((file) => {
		const occurrences = new Map<string, number>();
		let used = 0;
		for (const record of placed.get(file.name) ?? []) {
			if (winner.get(monthOf(record.date)) !== file.name) continue;
			const key = recordKey(record);
			const occurrence = (occurrences.get(key) ?? 0) + 1;
			occurrences.set(key, occurrence);
			records.push({ ...record, id: recordId(record, occurrence), source: file.name });
			used++;
		}
		const supplied = months.filter((m) => m.source === file.name).map((m) => m.month);
		let setAside = 0;
		for (const count of marked.get(file.name)?.values() ?? []) setAside += count;
		return { name: file.name, records: file.records.length, used, setAside, months: supplied };
	});
	records.sort(
		(a, b) =>
			compare(a.date, b.date) ||
			compare(a.classification, b.classification) ||
			compare(a.synopsis, b.synopsis) ||
			compare(a.id, b.id),
	);
	return { records, summary: { files: summaryFiles, months, outOfPlace } };
}

export function compare(a: string, b: string): number {
	return a < b ? -1 : a > b ? 1 : 0;
}

// Oldest first by PDF creation instant; a missing or unreadable time is oldest, ties go to the name.
export function byAge(
	a: { name: string; created: string | null },
	b: { name: string; created: string | null },
): number {
	return instant(a.created) - instant(b.created) || compare(a.name, b.name);
}

export function misplacement(file: ReportFile, record: ReportRecord): OutOfPlace["reason"] | null {
	if (file.range && (record.date < file.range.from || record.date > file.range.to))
		return "outside range";
	if (file.created && record.date > file.created.slice(0, 10)) return "after file was made";
	return null;
}

export function monthOf(date: string): string {
	return date.slice(0, 7);
}

function addOne(counts: Map<string, number>, key: string): void {
	counts.set(key, (counts.get(key) ?? 0) + 1);
}

function instant(created: string | null): number {
	const time = created === null ? Number.NaN : Date.parse(created);
	return Number.isNaN(time) ? Number.NEGATIVE_INFINITY : time;
}

// The first and last dates of the rows a file keeps once rows out of place and rows marked as
// duplicates are set aside: what
// the file really covers, which can be much less than the range its header asks for.
export function keptDates(file: ReportFile): { first: string; last: string } | null {
	let first: string | null = null;
	let last: string | null = null;
	for (const record of file.records) {
		if (misplacement(file, record) || isMarkedDuplicate(record)) continue;
		if (first === null || record.date < first) first = record.date;
		if (last === null || record.date > last) last = record.date;
	}
	return first !== null && last !== null ? { first, last } : null;
}
