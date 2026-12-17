import { describe, expect, it } from "vitest";
import { planFile } from "./apply";
import { recordId, recordKey } from "./identity";
import { compare, type MergedRecord, mergeReports, type ReportFile } from "./merge";
import type { ReportRecord } from "./types";

const row = (date: string, classification: string, synopsis: string): ReportRecord => ({
	date,
	classification,
	synopsis,
});

const january: ReportFile = {
	name: "2026-01",
	created: "2026-02-02T07:56:18-07:00",
	range: { from: "2026-01-01", to: "2026-01-31" },
	records: [
		row("2026-01-04", "THEFT", "Bicycle taken from a rack."),
		row("2026-01-05", "TRAFFIC ACCIDENT", "Two vehicle accident, no injuries."),
	],
};
const snapshot: ReportFile = {
	name: "2025",
	created: "2026-03-16T12:25:05-06:00",
	range: null,
	records: [
		row("2026-01-04", "THEFT", "Bicycle taken from a rack. Case closed."),
		row("2026-01-05", "TRAFFIC ACCIDENT", "Two vehicle accident, no injuries."),
		row("2026-02-01", "PUBLIC SERVICE", "Vehicle unlock for a resident."),
		row("2026-03-02", "SECURITY CHECK", "Business found secure."),
		row("2026-04-21", "ANIMAL PROBLEM", "Dated after the snapshot was made."),
	],
};
const february: ReportFile = {
	name: "2026-02",
	// Re-issued after the snapshot, so February comes from here and January from the snapshot.
	created: "2026-03-20T08:00:00-06:00",
	range: { from: "2026-02-01", to: "2026-02-28" },
	records: [
		row("2026-02-01", "PUBLIC SERVICE", "Vehicle unlock."),
		row("2026-02-03", "FRAUD", "Phone scam reported."),
	],
};
const march: ReportFile = {
	name: "2026-03",
	created: "2026-04-01T08:00:00-06:00",
	range: { from: "2026-03-01", to: "2026-03-31" },
	records: [
		row("2026-03-02", "SECURITY CHECK", "Business found secure."),
		row("2026-03-02", "SECURITY CHECK", "Business found secure."),
		row("2026-02-27", "THEFT", "Dated before the file's range."),
	],
};
// The same instant as march written in another offset, so the later name wins the tie.
const marchRepublished: ReportFile = {
	name: "2026-03b",
	created: "2026-04-01T07:00:00-07:00",
	range: null,
	records: [
		row("2026-03-02", "SECURITY CHECK", "Business found secure, door locked."),
		row("2026-03-02", "SECURITY CHECK", "Business found secure, door locked."),
	],
};
const aprilNoDate: ReportFile = {
	name: "2026-04",
	created: null,
	range: null,
	records: [row("2026-04-03", "DUI", "Driver arrested.")],
};

type MonthState = { sourceFile: string; sourceCreated: string | null; records: ReportRecord[] };

function applyInOrder(files: ReportFile[]): MergedRecord[] {
	const state = new Map<string, MonthState>();
	for (const file of files) {
		for (const [month, records] of planFile(file, state).replace) {
			state.set(month, { sourceFile: file.name, sourceCreated: file.created, records });
		}
	}
	const out: MergedRecord[] = [];
	for (const { sourceFile, records } of state.values()) {
		const occurrences = new Map<string, number>();
		for (const record of records) {
			const key = recordKey(record);
			const occurrence = (occurrences.get(key) ?? 0) + 1;
			occurrences.set(key, occurrence);
			out.push({ ...record, id: recordId(record, occurrence), source: sourceFile });
		}
	}
	return out.sort(
		(a, b) =>
			compare(a.date, b.date) ||
			compare(a.classification, b.classification) ||
			compare(a.synopsis, b.synopsis) ||
			compare(a.id, b.id),
	);
}

function permutations<T>(items: T[]): T[][] {
	if (items.length <= 1) return [items];
	return items.flatMap((item, i) =>
		permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest]),
	);
}

describe("planFile", () => {
	it("replaces every month that has no source yet", () => {
		const plan = planFile(january, new Map());
		expect([...plan.replace.keys()]).toEqual(["2026-01"]);
		expect(plan.replace.get("2026-01")).toEqual(january.records);
		expect(plan.skipped).toEqual([]);
	});

	it("skips a month whose current source is newer and says which", () => {
		const current = new Map([
			["2026-01", { sourceFile: "2025", sourceCreated: "2026-03-16T12:25:05-06:00" }],
		]);
		const plan = planFile(january, current);
		expect(plan.replace.size).toBe(0);
		expect(plan.skipped).toEqual([{ month: "2026-01", reason: "2025 is newer" }]);
	});

	it("replaces a month when the file is its current source, even if republished older", () => {
		const current = new Map([["2026-01", { sourceFile: "2026-01", sourceCreated: "2027-01-01" }]]);
		expect([...planFile(january, current).replace.keys()]).toEqual(["2026-01"]);
	});

	it("treats a missing creation time as oldest", () => {
		const current = new Map([["2026-04", { sourceFile: "2026-04x", sourceCreated: "2026-05-01" }]]);
		expect(planFile(aprilNoDate, current).skipped).toEqual([
			{ month: "2026-04", reason: "2026-04x is newer" },
		]);
		const unknown = new Map([["2026-04", { sourceFile: "2026-03z", sourceCreated: null }]]);
		expect([...planFile(aprilNoDate, unknown).replace.keys()]).toEqual(["2026-04"]);
	});

	it("gives a tie on the same instant to the later name", () => {
		const current = new Map([
			["2026-03", { sourceFile: march.name, sourceCreated: march.created }],
		]);
		expect([...planFile(marchRepublished, current).replace.keys()]).toEqual(["2026-03"]);
		const reversed = new Map([
			["2026-03", { sourceFile: marchRepublished.name, sourceCreated: marchRepublished.created }],
		]);
		expect(planFile(march, reversed).skipped).toEqual([
			{ month: "2026-03", reason: "2026-03b is newer" },
		]);
	});

	it("sets out-of-place rows aside so they cannot claim a month", () => {
		const plan = planFile(snapshot, new Map());
		expect([...plan.replace.keys()].sort()).toEqual(["2026-01", "2026-02", "2026-03"]);
		expect(plan.outOfPlace).toEqual([
			{ file: "2025", record: snapshot.records[4], reason: "after file was made" },
		]);
		expect(planFile(march, new Map()).outOfPlace).toEqual([
			{ file: "2026-03", record: march.records[2], reason: "outside range" },
		]);
	});

	it("sets aside rows marked as duplicates after rows out of place, and counts them by month", () => {
		const file: ReportFile = {
			...march,
			records: [
				...march.records,
				row("2026-03-05", "DEPARTMENT INFO", "This is a duplicate of 202601118"),
				row("2026-03-06", "DEPARTMENT INFO", "DUPLICATE. PLEASE DELETE. REF # 202603801."),
				row("2026-02-26", "DEPARTMENT INFO", "This is a duplicate of 202601118"),
			],
		};
		const plan = planFile(file, new Map());
		expect(plan.replace.get("2026-03")).toEqual(march.records.slice(0, 2));
		expect([...plan.setAside]).toEqual([["2026-03", 2]]);
		expect(plan.outOfPlace.map((o) => o.record.date)).toEqual(["2026-02-27", "2026-02-26"]);
	});

	it("does not let a month of marked rows alone be claimed", () => {
		const file: ReportFile = {
			...aprilNoDate,
			records: [row("2026-04-02", "DEPARTMENT INFO", "This is a duplicate of 202601118")],
		};
		const plan = planFile(file, new Map());
		expect(plan.replace.size).toBe(0);
		expect([...plan.setAside]).toEqual([["2026-04", 1]]);
	});

	it("ends where mergeReports does, whatever order the files arrive in", () => {
		const files = [january, snapshot, february, march, marchRepublished, aprilNoDate];
		const expected = mergeReports(files).records;
		expect(expected.map((r) => r.source)).toEqual([
			"2025",
			"2025",
			"2026-02",
			"2026-02",
			"2026-03b",
			"2026-03b",
			"2026-04",
		]);
		const orders = permutations(files);
		expect(orders).toHaveLength(720);
		for (const order of orders) expect(applyInOrder(order)).toEqual(expected);
	});
});
