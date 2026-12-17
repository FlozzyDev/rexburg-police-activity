import { replaceMonths } from "../src/db/store";
import type { ReportRecord } from "../src/ingest/types";

// Made-up rows spread over December 2025 to March 2026, with no February.
const dates = [
	"2025-12-30",
	"2025-12-31",
	"2026-01-01",
	"2026-01-02",
	"2026-01-03",
	"2026-01-15",
	"2026-03-01",
	"2026-03-02",
	"2026-03-31",
];
const classifications = [
	"THEFT",
	"PUBLIC SERVICE",
	"TRAFFIC ACCIDENT",
	"FRAUD",
	"",
	"ASSAULT",
	"CIVIL PROBLEM",
	"SUSPICIOUS",
];
const synopses = [
	"Bicycle taken from a rack",
	"Vehicle lockout assisted",
	"Two vehicle crash on Main Street",
	"Caller reported a phone scam",
	"Report taken",
	"Bicycles recovered near campus",
	"Neighbours disagree about a fence",
];

export const SAMPLE: ReportRecord[] = Array.from({ length: 36 }, (_, i) => ({
	date: dates[i % dates.length] ?? "",
	classification: classifications[i % classifications.length] ?? "",
	synopsis: synopses[i % synopses.length] ?? "",
}));

export async function loadSample(db: D1Database): Promise<void> {
	const months = new Map<string, ReportRecord[]>();
	for (const record of SAMPLE) {
		const month = record.date.slice(0, 7);
		months.set(month, [...(months.get(month) ?? []), record]);
	}
	await replaceMonths(db, { name: "sample.pdf", created: null }, months);
}
