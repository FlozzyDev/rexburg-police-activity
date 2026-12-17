export type ReportLink = { url: string; label: string };

// The city page links each report through a short link (5il.co, aptg.co) with no ".pdf" in it,
// and the same short-link hosts also serve the app-store badges. What marks a report is its
// link text, e.g. "2026 November Daily Activity Report".
const REPORT_TEXT = /daily activity report/i;
const ANCHOR = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
const HREF = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)')/i;

export function findReports(html: string, pageUrl: string): ReportLink[] {
	const reports: ReportLink[] = [];
	const seen = new Set<string>();
	for (const [, attributes = "", inner = ""] of html.matchAll(ANCHOR)) {
		const href = HREF.exec(attributes);
		const raw = href?.[1] ?? href?.[2];
		if (raw === undefined) continue;
		const label = textOf(inner);
		if (!REPORT_TEXT.test(label)) continue;
		let url: URL;
		try {
			url = new URL(decodeEntities(raw), pageUrl);
		} catch {
			continue;
		}
		if (url.protocol !== "https:" && url.protocol !== "http:") continue;
		if (seen.has(url.href)) continue;
		seen.add(url.href);
		reports.push({ url: url.href, label });
	}
	return reports;
}

const MONTHS = [
	"january",
	"february",
	"march",
	"april",
	"may",
	"june",
	"july",
	"august",
	"september",
	"october",
	"november",
	"december",
];

// "2026 December 1-15 Daily Activity Report" -> "2026-12"; a label with no month name -> null.
export function labelMonth(label: string): string | null {
	const year = /\b(\d{4})\b/.exec(label)?.[1];
	if (!year) return null;
	const words = label.toLowerCase().split(/[^a-z]+/);
	const index = MONTHS.findIndex((name) => words.includes(name));
	if (index < 0) return null;
	return `${year}-${String(index + 1).padStart(2, "0")}`;
}

// "2026-01" -> "2025-12", by string arithmetic since report dates carry no time zone.
export function previousMonth(month: string): string {
	const year = Number(month.slice(0, 4));
	const number = Number(month.slice(5, 7));
	if (number === 1) return `${year - 1}-12`;
	return `${year}-${String(number - 1).padStart(2, "0")}`;
}

function textOf(html: string): string {
	return decodeEntities(html.replace(/<[^>]*>/g, " "))
		.replace(/\s+/g, " ")
		.trim();
}

const ENTITIES: Record<string, string> = {
	amp: "&",
	lt: "<",
	gt: ">",
	quot: '"',
	apos: "'",
	nbsp: " ",
};

function decodeEntities(text: string): string {
	return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, name: string) => {
		if (name[0] === "#") {
			const hex = name[1] === "x" || name[1] === "X";
			const code = hex ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1));
			return code <= 0x10ffff ? String.fromCodePoint(code) : entity;
		}
		return ENTITIES[name.toLowerCase()] ?? entity;
	});
}
