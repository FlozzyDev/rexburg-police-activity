import { isMarkedDuplicate } from "./duplicates";
import { byAge, misplacement, monthOf, type OutOfPlace, type ReportFile } from "./merge";
import type { ReportRecord } from "./types";

export type FilePlan = {
	replace: Map<string, ReportRecord[]>;
	skipped: { month: string; reason: string }[];
	outOfPlace: OutOfPlace[];
	// Rows in place that the department marked as duplicates, per month; they are not stored.
	setAside: Map<string, number>;
};

// The per-file form of mergeReports: a month takes this file's rows when the file is at least as
// new as the month's current source, so applying files one at a time in any order ends where
// mergeReports does.
export function planFile(
	file: ReportFile,
	current: Map<string, { sourceFile: string; sourceCreated: string | null }>,
): FilePlan {
	const outOfPlace: OutOfPlace[] = [];
	const byMonth = new Map<string, ReportRecord[]>();
	const setAside = new Map<string, number>();
	for (const record of file.records) {
		const reason = misplacement(file, record);
		if (reason) {
			outOfPlace.push({ file: file.name, record, reason });
			continue;
		}
		const month = monthOf(record.date);
		if (isMarkedDuplicate(record)) {
			setAside.set(month, (setAside.get(month) ?? 0) + 1);
			continue;
		}
		const rows = byMonth.get(month);
		if (rows) rows.push(record);
		else byMonth.set(month, [record]);
	}

	const replace = new Map<string, ReportRecord[]>();
	const skipped: FilePlan["skipped"] = [];
	for (const [month, rows] of byMonth) {
		const source = current.get(month);
		if (
			!source ||
			source.sourceFile === file.name ||
			byAge(file, { name: source.sourceFile, created: source.sourceCreated }) > 0
		)
			replace.set(month, rows);
		else skipped.push({ month, reason: `${source.sourceFile} is newer` });
	}
	return { replace, skipped, outOfPlace, setAside };
}
