import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { recordId } from "../ingest/identity";
import type { ReportRecord } from "../ingest/types";
import {
	finishRun,
	getMonths,
	getSourceFile,
	lastFileOutcomes,
	latestRuns,
	listSourceFiles,
	logRun,
	type RunOutcome,
	replaceMonths,
	runTimes,
	type SourceFile,
	startRun,
	upsertSourceFile,
} from "./store";

const db = env.DB;
const november = { name: "2026-11.pdf", created: "2026-12-01T10:00:00Z" };

const accident: ReportRecord = {
	date: "2026-11-03",
	classification: "TRAFFIC ACCIDENT",
	synopsis: "Two vehicle crash on Main Street, no injuries",
};
const lockout: ReportRecord = {
	date: "2026-11-04",
	classification: "PUBLIC SERVICE",
	synopsis: "Vehicle lockout assisted",
};
const theft: ReportRecord = {
	date: "2026-11-05",
	classification: "THEFT",
	synopsis: "Bicycle reported taken from a rack",
};
const december: ReportRecord = {
	date: "2026-12-01",
	classification: "",
	synopsis: "Report taken",
};

async function storedIds(month: string): Promise<string[]> {
	const { results } = await db
		.prepare("SELECT id FROM records WHERE month = ?1 ORDER BY id")
		.bind(month)
		.all<{ id: string }>();
	return results.map((r) => r.id);
}

describe("replaceMonths", () => {
	it("stores rows with their month, group and source", async () => {
		const result = await replaceMonths(
			db,
			november,
			new Map([
				["2026-11", [accident, lockout]],
				["2026-12", [december]],
			]),
		);
		expect(result).toEqual({ added: 3, removed: 0 });
		const row = await db
			.prepare("SELECT * FROM records WHERE date = '2026-11-03'")
			.first<Record<string, string>>();
		expect(row).toEqual({
			id: recordId(accident, 1),
			date: "2026-11-03",
			month: "2026-11",
			classification: "TRAFFIC ACCIDENT",
			group_id: "traffic",
			synopsis: accident.synopsis,
			source_file: "2026-11.pdf",
		});
		const empty = await db
			.prepare("SELECT group_id FROM records WHERE month = '2026-12'")
			.first<{ group_id: string }>();
		expect(empty?.group_id).toBe("other");
		expect(await getMonths(db)).toEqual(
			new Map([
				["2026-11", { sourceFile: "2026-11.pdf", sourceCreated: "2026-12-01T10:00:00Z" }],
				["2026-12", { sourceFile: "2026-11.pdf", sourceCreated: "2026-12-01T10:00:00Z" }],
			]),
		);
	});

	it("reports nothing added or removed when the same rows are written again", async () => {
		const months = new Map([["2026-11", [accident, lockout, theft]]]);
		await replaceMonths(db, november, months);
		const before = await storedIds("2026-11");
		const again = await replaceMonths(db, { name: "2026-11b.pdf", created: null }, months);
		expect(again).toEqual({ added: 0, removed: 0 });
		expect(await storedIds("2026-11")).toEqual(before);
		expect(await getMonths(db)).toEqual(
			new Map([["2026-11", { sourceFile: "2026-11b.pdf", sourceCreated: null }]]),
		);
	});

	it("counts ids that are new or gone after an edit", async () => {
		await replaceMonths(db, november, new Map([["2026-11", [accident, lockout, theft]]]));
		const reworded = { ...lockout, synopsis: "Vehicle lockout, assisted owner" };
		const result = await replaceMonths(db, november, new Map([["2026-11", [accident, reworded]]]));
		expect(result).toEqual({ added: 1, removed: 2 });
		expect(await storedIds("2026-11")).toEqual(
			[recordId(accident, 1), recordId(reworded, 1)].sort(),
		);
	});

	it("leaves months it was not given alone", async () => {
		await replaceMonths(
			db,
			november,
			new Map([
				["2026-11", [accident]],
				["2026-12", [december]],
			]),
		);
		const result = await replaceMonths(db, november, new Map([["2026-11", [theft]]]));
		expect(result).toEqual({ added: 1, removed: 1 });
		expect(await storedIds("2026-12")).toEqual([recordId(december, 1)]);
	});

	it("stores two identical rows in a month as two records", async () => {
		const result = await replaceMonths(db, november, new Map([["2026-11", [theft, theft]]]));
		expect(result).toEqual({ added: 2, removed: 0 });
		expect(await storedIds("2026-11")).toEqual([recordId(theft, 1), recordId(theft, 2)].sort());
		const fewer = await replaceMonths(db, november, new Map([["2026-11", [theft]]]));
		expect(fewer).toEqual({ added: 0, removed: 1 });
	});

	it("does nothing for no months", async () => {
		expect(await replaceMonths(db, november, new Map())).toEqual({ added: 0, removed: 0 });
	});

	it("writes no months row for a month with no records, and removes one that was there", async () => {
		await replaceMonths(db, november, new Map([["2026-11", [accident, lockout]]]));
		expect(
			await replaceMonths(
				db,
				november,
				new Map([
					["2026-11", []],
					["2026-10", []],
				]),
			),
		).toEqual({ added: 0, removed: 2 });
		expect(await getMonths(db)).toEqual(new Map());
		expect(await storedIds("2026-11")).toEqual([]);
	});
});

describe("source files", () => {
	const file: SourceFile = {
		url: "https://example.test/2026-11.pdf",
		label: "November 2026",
		etag: '"abc"',
		lastModified: "Mon, 01 Dec 2026 10:00:00 GMT",
		sha256: null,
		created: "2026-12-01T10:00:00Z",
		rangeFrom: "2026-11-01",
		rangeTo: "2026-11-30",
		statedTotal: 327,
		firstDate: null,
		lastDate: null,
		newClassifications: [],
		possibleClassifications: [],
		markedDuplicates: 0,
		r2Key: null,
		firstSeen: "2026-12-07T14:00:00Z",
		lastChecked: "2026-12-07T14:00:00Z",
		status: "new",
	};

	it("round-trips a row and keeps first_seen on update", async () => {
		await upsertSourceFile(db, file);
		expect(await getSourceFile(db, file.url)).toEqual(file);
		const later = {
			...file,
			sha256: "ff",
			firstSeen: "2026-12-14T14:00:00Z",
			lastChecked: "2026-12-14T14:00:00Z",
			status: "applied",
		};
		await upsertSourceFile(db, later);
		expect(await listSourceFiles(db)).toEqual([{ ...later, firstSeen: file.firstSeen }]);
	});

	it("returns null for an unknown url", async () => {
		expect(await getSourceFile(db, "https://example.test/none.pdf")).toBeNull();
	});
});

describe("ingest runs", () => {
	it("records a run from start to finish, newest first", async () => {
		const first = await startRun(db, { started: "2026-12-07T14:00:00Z", fileUrl: null });
		await finishRun(db, first, {
			finished: "2026-12-07T14:00:01Z",
			outcome: "nothing new",
			added: 0,
			removed: 0,
			problems: [],
			notes: [],
		});
		const second = await startRun(db, {
			started: "2026-12-14T14:00:00Z",
			fileUrl: "https://example.test/2026-11.pdf",
		});
		expect(await latestRuns(db, 1)).toEqual([
			{
				id: second,
				started: "2026-12-14T14:00:00Z",
				finished: null,
				outcome: null,
				fileUrl: "https://example.test/2026-11.pdf",
				added: 0,
				removed: 0,
				problems: [],
				notes: [],
			},
		]);
		await finishRun(db, second, {
			finished: "2026-12-14T14:00:02Z",
			outcome: "refused",
			added: 0,
			removed: 0,
			problems: ["stated total 327, read 326"],
			notes: [],
		});
		const runs = await latestRuns(db, 5);
		expect(runs.map((r) => [r.id, r.outcome, r.problems])).toEqual([
			[second, "refused", ["stated total 327, read 326"]],
			[first, "nothing new", []],
		]);
	});

	it("gives each file's latest finished outcome and the last check and ingest times", async () => {
		const a = "https://example.test/a.pdf";
		const b = "https://example.test/b.pdf";
		expect(await runTimes(db)).toEqual({ lastCheck: null, lastIngest: null });
		const run = (started: string, fileUrl: string | null, outcome: RunOutcome) =>
			logRun(db, {
				started,
				finished: `${started}+1`,
				fileUrl,
				outcome,
				added: 0,
				removed: 0,
				problems: [],
				notes: [],
			});
		await run("2026-12-07T14:00:00Z", null, "ok");
		await run("2026-12-07T14:01:00Z", a, "ok");
		await run("2026-12-07T14:02:00Z", b, "ok");
		await run("2026-12-14T14:00:00Z", null, "nothing new");
		await run("2026-12-14T14:01:00Z", b, "failed");
		await startRun(db, { started: "2026-12-14T14:02:00Z", fileUrl: a });

		expect(await lastFileOutcomes(db)).toEqual(
			new Map([
				[a, "ok"],
				[b, "failed"],
			]),
		);
		expect(await runTimes(db)).toEqual({
			lastCheck: "2026-12-14T14:00:00Z",
			lastIngest: "2026-12-07T14:02:00Z+1",
		});
	});
});
