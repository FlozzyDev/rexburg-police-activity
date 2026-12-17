import { describe, expect, it } from "vitest";
import { KNOWN_CLASSIFICATIONS } from "../../../src/ingest/classifications";
import { GLOSSARY, glossaryEntry, guideAnchor, guideLink, METHOD } from "./glossary";

// Every classification the parser accepts, and the empty one some reports are published with.
const IN_DATA = ["", ...KNOWN_CLASSIFICATIONS];

describe("glossary", () => {
	it("describes every classification the data can hold", () => {
		const missing = IN_DATA.filter((c) => glossaryEntry(c) === undefined);
		expect(missing).toEqual([]);
	});

	it("describes nothing the data cannot hold, and each classification once", () => {
		const names = GLOSSARY.map((e) => e.classification);
		expect(names.filter((c) => !IN_DATA.includes(c))).toEqual([]);
		expect(new Set(names).size).toBe(names.length);
	});

	it("keeps to the house form", () => {
		for (const e of GLOSSARY) {
			expect(e.summary, e.classification).toMatch(/^(Usually |Too few reports to describe\.$)/);
			if (e.summary.startsWith("Too few")) expect(e.typical, e.classification).toEqual([]);
			expect(`${e.summary} ${e.note ?? ""}`, e.classification).not.toMatch(/misleading/i);
		}
	});

	it("gives one careful sentence and no examples for the sensitive classifications", () => {
		const careful = [
			"MENTAL SUBJECT",
			"DEATH",
			"SEXUAL ASSAULT",
			"SEX OFFENSE",
			"OTHER SEX OFFENSE",
			"PORNOGRAPHY",
			"JUVENILE PROBLEM",
			"SCHOOL OFFENSES",
			"MISSING PERSON",
		];
		for (const name of careful) {
			const entry = glossaryEntry(name);
			expect(entry?.typical, name).toEqual([]);
			expect(entry?.summary.match(/\.\s/g), name).toBeNull();
		}
	});

	it("has the method that the field guide shows", () => {
		expect(METHOD).toMatch(/not official or legal definitions/);
	});

	it("gives every classification its own anchor", () => {
		const anchors = GLOSSARY.map((e) => guideAnchor(e.classification));
		expect(new Set(anchors).size).toBe(anchors.length);
		expect(guideLink("SECURITY CHECK")).toBe("/guide#security-check");
		expect(guideAnchor("TRAFFIC (CRIMINAL VIOLATION)")).toBe("traffic-criminal-violation");
		expect(guideAnchor("TRAFFIC (CRIMINAL VIOLATION")).toBe("traffic-criminal-violation-2");
		expect(guideAnchor("")).toBe("no-classification");
	});
});
