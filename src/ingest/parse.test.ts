import { describe, expect, test } from "vitest";
import datedSynopsis from "../../test/fixtures/date-in-synopsis.md?raw";
import gluedRow from "../../test/fixtures/glued-row.md?raw";
import pageBreak from "../../test/fixtures/page-break.md?raw";
import reportEnd from "../../test/fixtures/report-end.md?raw";
import reportStart from "../../test/fixtures/report-start.md?raw";
import slashAndPageBreak from "../../test/fixtures/slash-and-page-break.md?raw";
import wrappedClassification from "../../test/fixtures/wrapped-classification.md?raw";
import { parseReport } from "./parse";

describe("report start", () => {
	const parsed = parseReport(reportStart);

	test("reads range and stated total from the header", () => {
		expect(parsed.range).toEqual({ from: "2026-11-01", to: "2026-11-30" });
		expect(parsed.statedTotal).toBe(327);
	});

	test("reads the creation time from the PDF metadata, keeping its offset", () => {
		expect(parsed.created).toBe("2026-12-01T07:48:35-07:00");
	});

	test("splits the header from the first row fused to it", () => {
		expect(parsed.records[0]).toEqual({
			date: "2026-11-01",
			classification: "ASSAULT",
			synopsis:
				"Officers responded to a residence for a active domestic. When Officers Arrived the could hear an active disturbance coming from inside the residence. Officer made contact with the involved party and one male was arrested for felony domestic battery.",
		});
	});

	test("keeps a short classification apart from an upper-case synopsis start", () => {
		expect(parsed.records[5]).toEqual({
			date: "2026-11-01",
			classification: "DUI",
			synopsis: "Officers responded to a report of a drunk driver.",
		});
		expect(parsed.records.find((r) => r.synopsis.startsWith("A report of a lost"))).toEqual({
			date: "2026-11-02",
			classification: "PROPERTY",
			synopsis: "A report of a lost item was taken.",
		});
	});

	test("counts every row and reports the shortfall against the stated total", () => {
		expect(parsed.records).toHaveLength(12);
		expect(parsed.records[11]?.classification).toBe("STOLEN VEHICLE");
		expect(parsed.problems).toEqual(["Parsed 12 records but the header states 327"]);
	});
});

describe("report end", () => {
	const parsed = parseReport(reportEnd);
	const last = parsed.records.slice(-8);

	test("keeps rows with an empty classification and an empty synopsis", () => {
		expect(last.map((r) => [r.classification, r.synopsis.slice(0, 20)])).toEqual([
			["FORGERY", "Officers responded t"],
			["", ""],
			["DAMAGED PROPERTY", "Officers responded t"],
			["", ""],
			["PUBLIC SERVICE", ""],
			["MENTAL SUBJECT", "Rexburg Police assis"],
			["MISSING PERSON", "Officers took a repo"],
			["", ""],
		]);
		expect(last.every((r) => r.date === "2026-11-30")).toBe(true);
	});

	test("drops the footer glued to the last row", () => {
		expect(parsed.records.at(-1)).toEqual({ date: "2026-11-30", classification: "", synopsis: "" });
		expect(parsed.records.some((r) => r.synopsis.includes("For more information"))).toBe(false);
	});

	test("with no header there is no range or total, and that is reported", () => {
		expect(parsed.range).toBeNull();
		expect(parsed.statedTotal).toBeNull();
		expect(parsed.created).toBeNull();
		expect(parsed.problems).toEqual(["No stated total in the header"]);
	});
});

test("a classification with brackets, wrapped over two lines", () => {
	const parsed = parseReport(wrappedClassification);
	expect(parsed.records[0]).toEqual({
		date: "2024-01-01",
		classification: "TRAFFIC (CRIMINAL VIOLATION)",
		synopsis:
			"On 01/01/2024 officers pulled over a vehicle and cited and released the driver for a 2nd vehicle insurance violation.",
	});
	expect(parsed.records).toHaveLength(3);
});

test("a synopsis line that starts with a date does not open a row", () => {
	const parsed = parseReport(datedSynopsis);
	expect(parsed.records.map((r) => r.classification)).toEqual(["PUBLIC PEACE", "TRAFFIC ACCIDENT"]);
	expect(parsed.records[0]?.synopsis).toContain("on 01/10/2024 in the skylight area.");
	expect(parsed.records[1]?.synopsis).toBe(
		"A walk in accident report was made. Accident happened on 1/11/2024 9:40 / 2nd South 1st West Rexburg, ID.83440.",
	);
});

test("a synopsis above its date line at the top of a page goes to that row", () => {
	const parsed = parseReport(pageBreak);
	const [departmentInfo, securityCheck, property] = parsed.records.slice(-3);
	expect(departmentInfo?.synopsis).toBe(
		"Police were informed of suspicious anonymous letters being sent to an employee of a local news company.",
	);
	expect(securityCheck).toEqual({
		date: "2026-04-28",
		classification: "SECURITY CHECK",
		synopsis:
			"Police responded to a welfare check. Police made contact with the individual and found them to be safe.",
	});
	expect(property?.synopsis).toBe(
		"Officer's responded to retrieve an item that was left at a construction site on the 1200th block of Castle Pines Lane.",
	);
});

test("text at the top of a page continues the previous row when the next row has a synopsis", () => {
	const text = [
		"### Page 1",
		"4/28/2026 DEPARTMENT INFO Police were informed of suspicious anonymous letters being sent to",
		"an employee of a local news",
		"### Page 2",
		"company.",
		"4/28/2026 PUBLIC SERVICE Fingerprints were taken for the public.",
	].join("\n");
	expect(parseReport(text).records.map((r) => r.synopsis)).toEqual([
		"Police were informed of suspicious anonymous letters being sent to an employee of a local news company.",
		"Fingerprints were taken for the public.",
	]);
});

test("a slash in a classification, and a page marker glued to a row", () => {
	const parsed = parseReport(slashAndPageBreak);
	expect(parsed.records).toEqual([
		{
			date: "2026-01-31",
			classification: "HEALTH/SAFETY",
			synopsis: "Officers took a report of a welfare check.",
		},
		{
			date: "2026-01-31",
			classification: "TRAFFIC ACCIDENT",
			synopsis:
				"Officers responded to a two vehicle accident with blockage. This incident has been documented.",
		},
	]);
});

test("a row glued to the end of the previous synopsis is split off", () => {
	const parsed = parseReport(gluedRow);
	expect(parsed.records.map((r) => r.classification)).toEqual([
		"FAMILY DISTURBANCE",
		"SUSPICIOUS",
		"CIVIL PROBLEM",
		"TRAFFIC ACCIDENT",
	]);
	expect(parsed.records[0]?.synopsis.endsWith("talked to the residents, then left.")).toBe(true);
	expect(parsed.records[1]?.synopsis).toBe(
		"Officers responded to a report of suspicious activity.",
	);
});

test("empty input gives no records and does not throw", () => {
	expect(parseReport("")).toEqual({
		created: null,
		range: null,
		statedTotal: null,
		records: [],
		problems: ["No stated total in the header"],
		notes: [],
		newClassifications: [],
		possibleClassifications: [],
	});
});

test("text that is not a report is reported, not guessed at", () => {
	const parsed = parseReport("# notes.pdf\nnothing here");
	expect(parsed.records).toEqual([]);
	expect(parsed.problems).toContain('Text before the first row: "# notes.pdf nothing here"');
});
