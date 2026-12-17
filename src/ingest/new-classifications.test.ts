import { describe, expect, test } from "vitest";
import { KNOWN_CLASSIFICATIONS } from "./classifications";
import { isCalendarDate, isUncertain, looksLikeClassification } from "./new-classifications";
import { parseReport } from "./parse";

// Real rows (each cut at the end of its first line), parsed as if the department had just added
// the classification: it is left out of the known list.
const without = (name: string) => KNOWN_CLASSIFICATIONS.filter((k) => k !== name);

const AGENCY = [
	"3/1/2026 AGENCY ASSIST Rexburg Police assisted the Madison County Sheriff's Office with a DUI investigation.",
	"3/3/2026 AGENCY ASSIST Officers assisted Health and Welfare in the court ordered removal of several children from a local",
	"3/9/2026 AGENCY ASSIST Rexburg Police K9 assisted Madison County Sheriff's Office with a traffic stop in the 200 block of",
	"3/12/2026 AGENCY ASSIST A K9 team assisted another agency with a search of a jail.",
	"9/26/2024 AGENCY ASSIST K9 Police assisted with a drug search at the Madison County Jail.",
	"1/16/2024 AGENCY ASSIST A K9 team was called out to assist another agency with a search of rooms for drugs. There was a",
].join("\n");

describe("a classification the department has added", () => {
	test("a longer new name that begins with a shorter one gives its extra words back", () => {
		const parsed = parseReport(AGENCY, without("AGENCY ASSIST"));
		expect(parsed.records.map((r) => r.classification)).toEqual(Array(6).fill("AGENCY ASSIST"));
		expect(parsed.records[3]?.synopsis).toBe(
			"A K9 team assisted another agency with a search of a jail.",
		);
		expect(parsed.records[4]?.synopsis).toBe(
			"K9 Police assisted with a drug search at the Madison County Jail.",
		);
		expect(parsed.newClassifications).toEqual([
			{ name: "AGENCY ASSIST", rows: 6, uncertain: false },
		]);
		expect(parsed.notes).toEqual(['New classification "AGENCY ASSIST", 6 rows, put in Other']);
		// The same rows as with the full list, name and all.
		expect(parsed.records).toEqual(parseReport(AGENCY).records);
	});

	test("a lone new name is kept as read and marked uncertain", () => {
		const parsed = parseReport(
			"4/8/2024 CONTROLLED SUBSTANCE RPD Investigations Division were informed of a possible narcotics delivery.\n3/26/2024 CONTROLLED SUBSTANCE RPD is investigating an ongoing case for delivery of narcotics.",
			without("CONTROLLED SUBSTANCE"),
		);
		expect(parsed.newClassifications).toEqual([
			{ name: "CONTROLLED SUBSTANCE RPD", rows: 2, uncertain: true },
		]);
		expect(parsed.notes).toEqual([
			'New classification "CONTROLLED SUBSTANCE RPD", 2 rows, put in Other; the name may be incomplete',
		]);
	});

	test("four well-shaped new names are more than three", () => {
		const parsed = parseReport(
			[
				"11/1/2026 NEW ONE a.",
				"11/1/2026 NEW TWO b.",
				"11/1/2026 NEW THREE c.",
				"11/1/2026 NEW FOUR d.",
			].join("\n"),
		);
		expect(parsed.problems).toContain(
			'4 new classifications, more than 3: "NEW ONE", "NEW TWO", "NEW THREE", "NEW FOUR"',
		);
	});

	test("a misread column is still a problem", () => {
		const parsed = parseReport(
			"11/1/2026 OFFICERS RESPONDED TO A CALL, SPOKE WITH THE CALLER AND LEFT. Nothing more.",
		);
		expect(parsed.newClassifications).toEqual([]);
		expect(parsed.problems).toContain(
			'Unknown classification "OFFICERS RESPONDED TO A CALL, SPOKE WITH THE CALLER AND LEFT." on 2026-11-01',
		);
	});

	test("an unknown name on a date that does not exist is a problem", () => {
		const parsed = parseReport("2/30/2026 NEW KIND A report was taken.");
		expect(parsed.newClassifications).toEqual([]);
		expect(parsed.problems).toContain('Unknown classification "NEW KIND" on 2026-02-30');
	});

	test("the shape of a classification, and when a name is uncertain", () => {
		expect(looksLikeClassification("BOMB THREAT/EXPLOSION")).toBe(true);
		expect(looksLikeClassification("TRAFFIC (CRIMINAL VIOLATION")).toBe(true);
		expect(looksLikeClassification("A".repeat(40))).toBe(true);
		expect(looksLikeClassification("A".repeat(41))).toBe(false);
		expect(looksLikeClassification("CALLED. LEFT")).toBe(false);
		expect(looksLikeClassification("Theft")).toBe(false);
		expect(isCalendarDate("2024-02-29")).toBe(true);
		expect(isCalendarDate("2026-02-29")).toBe(false);
		expect(isCalendarDate("2026-13-01")).toBe(false);
		expect(isUncertain("PARKING COMPLAINT", 3)).toBe(false);
		expect(isUncertain("PARKING COMPLAINT", 2)).toBe(true);
		expect(isUncertain("AGENCY ASSIST A", 5)).toBe(true);
		expect(isUncertain("AGENCY ASSIST K9", 5)).toBe(true);
		expect(isUncertain("AGENCY ASSIST RPD", 5)).toBe(false);
	});
});

describe("a known classification that may be cut short", () => {
	test("three rows opening with the same capitals are noted, the rows unchanged", () => {
		const text = [
			"5/1/2026 FRAUD IDENTITY Officers took a report of a stolen card number.",
			"5/2/2026 FRAUD IDENTITY Officers took a report of a used bank account.",
			"5/3/2026 FRAUD IDENTITY A report of a false loan was taken.",
			"5/4/2026 FRAUD A phone scam was reported.",
		].join("\n");
		const parsed = parseReport(text);
		expect(parsed.records.map((r) => r.classification)).toEqual(Array(4).fill("FRAUD"));
		expect(parsed.records[0]?.synopsis).toBe(
			"IDENTITY Officers took a report of a stolen card number.",
		);
		expect(parsed.possibleClassifications).toEqual([{ name: "FRAUD IDENTITY", rows: 3 }]);
		expect(parsed.notes).toEqual(["possible new classification FRAUD IDENTITY, 3 rows"]);
		expect(parsed.problems).toEqual(["No stated total in the header"]);
	});

	test("a run that opens synopses under other classifications too is not noted", () => {
		const text = [
			"5/1/2026 CONTROLLED SUBSTANCE RPD is investigating a case.",
			"5/2/2026 CONTROLLED SUBSTANCE RPD is investigating a second case.",
			"5/3/2026 CONTROLLED SUBSTANCE RPD is investigating a third case.",
			"5/4/2026 FRAUD RPD is investigating a scam.",
		].join("\n");
		expect(parseReport(text).possibleClassifications).toEqual([]);
	});
});
