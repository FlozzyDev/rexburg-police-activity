import type {
	ClassificationCount,
	Filters,
	MonthCount,
	ReportRow,
	Sort,
} from "../../../src/api/types";

export const MAX_Q = 100;
export const PAGE_SIZE = 25;

// A report with its words written once as " word word … ", so a search is a substring test.
export type Prepared = { report: ReportRow; text: string };

// Words are runs of letters and numbers, compared without case or accents, as SQLite's unicode61
// tokenizer compared them when the search ran on the server.
export function words(text: string): string[] {
	return (
		text
			.normalize("NFD")
			.replace(/\p{M}/gu, "")
			.toLowerCase()
			.match(/[\p{L}\p{N}]+/gu) ?? []
	);
}

export function prepare(reports: readonly ReportRow[]): Prepared[] {
	return reports.map((report) => ({
		report,
		text: ` ${words(`${report.classification} ${report.synopsis}`).join(" ")} `,
	}));
}

// Every word must appear whole, except the last, which may be the start of a word: it may still
// be being typed. Null when there is no word to look for.
function wordTest(q: string): ((text: string) => boolean) | null {
	const found = words(q);
	if (found.length === 0) return null;
	const needles = found.map((w, i) => (i === found.length - 1 ? ` ${w}` : ` ${w} `));
	return (text) => needles.every((n) => text.includes(n));
}

export function isSearchable(q: string): boolean {
	return words(q).length > 0;
}

function firstOnOrAfter(prepared: readonly Prepared[], date: string): number {
	let lo = 0;
	let hi = prepared.length;
	while (lo < hi) {
		const mid = (lo + hi) >> 1;
		if ((prepared[mid] as Prepared).report.date < date) lo = mid + 1;
		else hi = mid;
	}
	return lo;
}

// The reports that match, in the order given (date order, then id).
export function filterReports(prepared: readonly Prepared[], filters: Filters): ReportRow[] {
	const { from, to } = filters;
	const groups = filters.groups.length > 0 ? new Set(filters.groups) : null;
	const classifications =
		filters.classifications.length > 0 ? new Set(filters.classifications) : null;
	const test = filters.q === undefined ? undefined : wordTest(filters.q);
	if (test === null) return [];
	const out: ReportRow[] = [];
	// The reports are in date order, so the period is found by halving and read straight through.
	const start = from === undefined ? 0 : firstOnOrAfter(prepared, from);
	for (let i = start; i < prepared.length; i++) {
		const { report, text } = prepared[i] as Prepared;
		if (to !== undefined && report.date > to) break;
		if (groups && !groups.has(report.group)) continue;
		if (classifications && !classifications.has(report.classification)) continue;
		if (test && !test(text)) continue;
		out.push(report);
	}
	return out;
}

export type ReportPage = { total: number; page: number; pageSize: number; records: ReportRow[] };

// `rows` are oldest first; newest first is the same order reversed.
export function pageOf(rows: readonly ReportRow[], sort: Sort, page: number): ReportPage {
	const start = (page - 1) * PAGE_SIZE;
	const records =
		sort === "oldest"
			? rows.slice(start, start + PAGE_SIZE)
			: rows
					.slice(Math.max(0, rows.length - start - PAGE_SIZE), Math.max(0, rows.length - start))
					.reverse();
	return { total: rows.length, page, pageSize: PAGE_SIZE, records };
}

export function countByMonth(rows: readonly ReportRow[]): MonthCount[] {
	const counts = new Map<string, number>();
	for (const r of rows) {
		const month = r.date.slice(0, 7);
		counts.set(month, (counts.get(month) ?? 0) + 1);
	}
	return [...counts].map(([month, count]) => ({ month, count }));
}

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// Most frequent first, ties by name; a classification is counted per group.
export function topClassifications(rows: readonly ReportRow[], top: number): ClassificationCount[] {
	const counts = new Map<string, ClassificationCount>();
	for (const r of rows) {
		const key = `${r.group}\u0000${r.classification}`;
		const entry = counts.get(key);
		if (entry) entry.count++;
		else counts.set(key, { classification: r.classification, group: r.group, count: 1 });
	}
	return [...counts.values()]
		.sort((a, b) => b.count - a.count || byText(a.classification, b.classification))
		.slice(0, top);
}
