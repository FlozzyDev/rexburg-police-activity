import { expect, test } from "vitest";
import { recordId } from "./identity";
import { keptDates, mergeReports, type ReportFile } from "./merge";
import type { ReportRecord } from "./types";

const row = (date: string, classification: string, synopsis: string): ReportRecord => ({
	date,
	classification,
	synopsis,
});

const janAccident = row("2026-01-05", "TRAFFIC ACCIDENT", "Two vehicle accident, no injuries.");
const janTheft = row("2026-01-04", "THEFT", "Bicycle taken from a rack.");
const janTheftEdited = row("2026-01-04", "THEFT", "Bicycle taken from a rack. Case closed.");
const febService = row("2026-02-01", "PUBLIC SERVICE", "Vehicle unlock.");
const febServiceEdited = row("2026-02-01", "PUBLIC SERVICE", "Vehicle unlock for a resident.");
const decFirst = row("2026-12-02", "SECURITY CHECK", "Business found secure.");
const decLate = row("2026-12-20", "ANIMAL PROBLEM", "Dog at large returned to owner.");

const january: ReportFile = {
	name: "2026-01",
	created: "2026-02-02T07:56:18-07:00",
	range: null,
	records: [janTheft, janAccident],
};
const snapshot: ReportFile = {
	name: "2025",
	created: "2026-03-16T12:25:05-06:00",
	range: null,
	records: [janTheftEdited, janAccident, febService],
};
const february: ReportFile = {
	name: "2026-02",
	created: "2026-04-01T08:00:00-06:00",
	range: null,
	records: [febServiceEdited],
};

test("a newer snapshot replaces an older monthly file and loses to a newer one", () => {
	const { records, summary } = mergeReports([january, snapshot, february]);
	expect(records.map((r) => [r.date, r.synopsis, r.source])).toEqual([
		["2026-01-04", janTheftEdited.synopsis, "2025"],
		["2026-01-05", janAccident.synopsis, "2025"],
		["2026-02-01", febServiceEdited.synopsis, "2026-02"],
	]);
	expect(summary.months).toEqual([
		{ month: "2026-01", source: "2025", replaced: ["2026-01"], setAside: 0 },
		{ month: "2026-02", source: "2026-02", replaced: ["2025"], setAside: 0 },
	]);
	expect(summary.files).toEqual([
		{ name: "2026-01", records: 2, used: 0, setAside: 0, months: [] },
		{ name: "2025", records: 3, used: 2, setAside: 0, months: ["2026-01"] },
		{ name: "2026-02", records: 1, used: 1, setAside: 0, months: ["2026-02"] },
	]);
});

test("a partial file made mid-month loses to the whole-month file made later", () => {
	const partial = {
		name: "2026-12a",
		created: "2026-12-16T08:11:38-07:00",
		range: null,
		records: [decFirst],
	};
	const whole = {
		name: "2026-12",
		created: "2027-01-02T08:00:00-07:00",
		range: null,
		records: [decFirst, decLate],
	};
	const { records, summary } = mergeReports([partial, whole]);
	expect(records.map((r) => [r.date, r.source])).toEqual([
		["2026-12-02", "2026-12"],
		["2026-12-20", "2026-12"],
	]);
	expect(summary.months).toEqual([
		{ month: "2026-12", source: "2026-12", replaced: ["2026-12a"], setAside: 0 },
	]);
	expect(records[0]?.id).toBe(recordId(decFirst, 1));
});

test("the order files are given in does not matter", () => {
	const forward = mergeReports([january, snapshot, february]);
	const backward = mergeReports([february, snapshot, january]);
	expect(backward.records).toEqual(forward.records);
	expect(backward.summary.months).toEqual(forward.summary.months);
});

test("creation times are compared as instants, not as text", () => {
	// 10:00-07:00 is 17:00 UTC, later than 12:00-04:00 (16:00 UTC), though it sorts first as text.
	const west = {
		name: "a",
		created: "2026-03-01T10:00:00-07:00",
		range: null,
		records: [janTheft],
	};
	const east = {
		name: "b",
		created: "2026-03-01T12:00:00-04:00",
		range: null,
		records: [janTheftEdited],
	};
	expect(mergeReports([west, east]).summary.months[0]?.source).toBe("a");
});

test("a file with no creation time is oldest, and ties go to the later name", () => {
	const unknown = { name: "z", created: null, range: null, records: [janTheft] };
	const known = {
		name: "a",
		created: "2026-01-31T00:00:00-07:00",
		range: null,
		records: [janTheftEdited],
	};
	expect(mergeReports([unknown, known]).summary.months[0]?.source).toBe("a");
	const same = "2026-02-02T07:56:18-07:00";
	const tie = mergeReports([
		{ name: "y", created: same, range: null, records: [janTheft] },
		{ name: "x", created: same, range: null, records: [janTheftEdited] },
	]);
	expect(tie.summary.months[0]).toEqual({
		month: "2026-01",
		source: "y",
		replaced: ["x"],
		setAside: 0,
	});
});

test("identical rows in the winning file are all kept, with occurrence ids", () => {
	const file = {
		name: "2026-01",
		created: null,
		range: null,
		records: [janAccident, janAccident, janTheft],
	};
	const { records } = mergeReports([file]);
	expect(records).toHaveLength(3);
	expect(records.filter((r) => r.date === "2026-01-05").map((r) => r.id)).toEqual(
		[recordId(janAccident, 1), recordId(janAccident, 2)].sort(),
	);
});

test("reading the same file again gives the same ids", () => {
	const again = { ...january, name: "2026-01-again" };
	const once = mergeReports([january]).records;
	const twice = mergeReports([january, again]).records;
	expect(twice.map((r) => r.id)).toEqual(once.map((r) => r.id));
	expect(twice.every((r) => r.source === "2026-01-again")).toBe(true);
});

test("no files give no records", () => {
	expect(mergeReports([])).toEqual({
		records: [],
		summary: { files: [], months: [], outOfPlace: [] },
	});
});

test("one stray old-month row in a newer file does not take that month", () => {
	const stray = row("2026-01-30", "THEFT", "Report entered in the wrong month.");
	const marchFile: ReportFile = {
		name: "2026-03",
		created: "2026-04-01T08:17:02-06:00",
		range: { from: "2026-03-01", to: "2026-03-31" },
		records: [row("2026-03-02", "THEFT", "Wallet taken."), stray],
	};
	const { records, summary } = mergeReports([january, marchFile]);
	expect(summary.months.map((m) => [m.month, m.source])).toEqual([
		["2026-01", "2026-01"],
		["2026-03", "2026-03"],
	]);
	expect(records.filter((r) => r.date.startsWith("2026-01")).map((r) => r.source)).toEqual([
		"2026-01",
		"2026-01",
	]);
	expect(summary.outOfPlace).toEqual([{ file: "2026-03", record: stray, reason: "outside range" }]);
	expect(summary.files.find((f) => f.name === "2026-03")).toEqual({
		name: "2026-03",
		records: 2,
		used: 1,
		setAside: 0,
		months: ["2026-03"],
	});
});

test("a row dated after its file was made is listed and not output", () => {
	const future = row("2026-04-21", "TRAFFIC PROBLEM", "Vehicle weaving within its lane.");
	const madeInMarch: ReportFile = {
		name: "2025",
		created: "2026-03-16T23:30:00-06:00",
		range: { from: "2026-01-01", to: "2026-12-31" },
		records: [row("2026-03-16", "THEFT", "Same day as the file."), future],
	};
	const { records, summary } = mergeReports([madeInMarch]);
	expect(records.map((r) => r.date)).toEqual(["2026-03-16"]);
	expect(summary.months.map((m) => m.month)).toEqual(["2026-03"]);
	expect(summary.outOfPlace).toEqual([
		{ file: "2025", record: future, reason: "after file was made" },
	]);
});

test("a null range and a null creation time skip the checks", () => {
	const anyDates: ReportFile = {
		name: "old",
		created: null,
		range: null,
		records: [row("1999-01-01", "THEFT", "Very old."), row("2099-01-01", "THEFT", "Far future.")],
	};
	const { records, summary } = mergeReports([anyDates]);
	expect(records).toHaveLength(2);
	expect(summary.outOfPlace).toEqual([]);
});

test("keptDates are the dates of the rows a file keeps, not its header range", () => {
	const row = (date: string) => ({ date, classification: "THEFT", synopsis: "" });
	const file = {
		name: "2025",
		created: "2026-03-17T08:00:00-06:00",
		range: { from: "2026-01-01", to: "2026-12-31" },
		records: [row("2026-03-16"), row("2026-01-01"), row("2025-12-31"), row("2026-03-20")],
	};
	expect(keptDates(file)).toEqual({ first: "2026-01-01", last: "2026-03-16" });
	expect(keptDates({ ...file, records: [row("2025-12-31")] })).toBeNull();
	const marked = { ...row("2026-03-18"), synopsis: "Duplicate of event number 202604150" };
	expect(keptDates({ ...file, records: [...file.records, marked] })?.last).toBe("2026-03-16");
});

test("rows marked as duplicates are not output and are counted for the month's source only", () => {
	const note = (date: string) => row(date, "DEPARTMENT INFO", "This is a duplicate of 202601118");
	const older = { ...january, records: [janTheft, note("2026-01-06"), note("2026-01-07")] };
	const newer = { ...snapshot, records: [janTheftEdited, note("2026-01-06")] };
	const { records, summary } = mergeReports([older, newer]);
	expect(records.map((r) => r.synopsis)).toEqual([janTheftEdited.synopsis]);
	expect(summary.months).toEqual([
		{ month: "2026-01", source: "2025", replaced: ["2026-01"], setAside: 1 },
	]);
	expect(summary.files.map((f) => [f.name, f.setAside])).toEqual([
		["2026-01", 2],
		["2025", 1],
	]);
});
