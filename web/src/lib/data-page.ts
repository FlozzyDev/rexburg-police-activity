import type { MonthCount, ReportRow, StatusResponse } from "../../../src/api/types";
import { downloadName, type FileKind, fileBody } from "./download";
import type { DataRange } from "./explore";
import { formatDate, formatNumber } from "./format";
import { clampDate, publishedYears } from "./periods";

// Decimal units, as a browser's download list shows them.
export function formatSize(bytes: number): string {
	if (bytes < 1000) return `${formatNumber(bytes)} ${bytes === 1 ? "byte" : "bytes"}`;
	const kb = Math.round(bytes / 1000);
	if (kb < 1000) return `${formatNumber(kb)} KB`;
	return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

export type DownloadFile = {
	// "all" or a year.
	id: string;
	rows: number;
	// Bytes of each file, once its reports are in the browser; null until then.
	sizes: Record<FileKind, number> | null;
	name: (kind: FileKind) => string;
};

export const KINDS: readonly FileKind[] = ["csv", "json"];

// One line for every report, then one for each year that has reports. `loaded` holds the reports
// of the years already in the browser, oldest first; a line has sizes only when all its years are
// there. `retrieved` stands in for the time a file is made (it is always the same length, so the
// size is the size of the file saved). A year's file is named by the first and last dates the
// data has in that year.
export function downloadFiles(
	months: readonly MonthCount[],
	range: DataRange,
	loaded: ReadonlyMap<string, readonly ReportRow[]>,
	retrieved: string,
): DownloadFile[] {
	const years = publishedYears(months);
	const counted = (year: string | null) =>
		months
			.filter((m) => year === null || m.month.startsWith(year))
			.reduce((sum, m) => sum + m.count, 0);
	const line = (id: string, of: readonly string[]): DownloadFile => {
		const dates =
			id === "all"
				? {}
				: {
						from: clampDate(`${id}-01-01`, range.first, range.last),
						to: clampDate(`${id}-12-31`, range.first, range.last),
					};
		const parts = of.map((y) => loaded.get(y));
		const rows = parts.every((p) => p !== undefined) ? (parts.flat() as ReportRow[]) : null;
		return {
			id,
			rows: rows ? rows.length : counted(id === "all" ? null : id),
			sizes: rows
				? {
						csv: fileBody("csv", rows, retrieved).size,
						json: fileBody("json", rows, retrieved).size,
					}
				: null,
			name: (kind) => downloadName(dates, kind),
		};
	};
	return [line("all", years), ...years.map((year) => line(year, [year]))];
}

// A response cut to its first lines, set out as JSON when it is JSON.
export function excerpt(body: string, lines: number): { text: string; more: number } {
	let shown = body;
	try {
		shown = JSON.stringify(JSON.parse(body), null, 2);
	} catch {
		// Not JSON: shown as it came.
	}
	const all = shown.split("\n");
	return { text: all.slice(0, lines).join("\n"), more: Math.max(0, all.length - lines) };
}

export function byteLength(text: string): number {
	return new TextEncoder().encode(text).length;
}

// When the site last looked at the department's page and what it holds from it, in words.
export function statusSentences(status: StatusResponse): string[] {
	const read = status.files.filter((f) => f.status === "ok").length;
	const refused = status.files.filter((f) => f.status === "refused").length;
	const day = (time: string) => formatDate(time.slice(0, 10));
	const files = `${formatNumber(status.files.length)} ${status.files.length === 1 ? "file" : "files"}`;
	const out = [
		status.lastCheck
			? `The site last checked the department's page on ${day(status.lastCheck)}.`
			: "No check of the department's page has been recorded yet.",
		refused > 0
			? `It holds ${files} from that page: ${formatNumber(read)} read and ${formatNumber(refused)} refused because ${refused === 1 ? "it" : "they"} did not pass the checks.`
			: `It holds ${files} from that page, all read.`,
	];
	if (status.lastIngest) out.push(`Reports were last added on ${day(status.lastIngest)}.`);
	return out;
}
