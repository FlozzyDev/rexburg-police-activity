import { expect, it } from "vitest";
import { toCsv } from "./csv";
import type { RecordRow } from "./types";

const row = (over: Partial<RecordRow>): RecordRow => ({
	id: "abc",
	date: "2026-01-02",
	classification: "THEFT",
	group: "property",
	synopsis: "Bicycle taken",
	...over,
});

it("writes the header and one CRLF-ended line per row", () => {
	expect(toCsv([row({}), row({ id: "def" })])).toBe(
		"date,classification,group,synopsis,id\r\n" +
			"2026-01-02,THEFT,property,Bicycle taken,abc\r\n" +
			"2026-01-02,THEFT,property,Bicycle taken,def\r\n",
	);
	expect(toCsv([])).toBe("date,classification,group,synopsis,id\r\n");
});

it("quotes cells with commas, quotes and line breaks", () => {
	expect(toCsv([row({ synopsis: 'Said "hello", left\nthen\r\nreturned' })])).toBe(
		'date,classification,group,synopsis,id\r\n2026-01-02,THEFT,property,"Said ""hello"", left\nthen\r\nreturned",abc\r\n',
	);
});

it("puts an apostrophe before cells that start like formulas", () => {
	for (const start of ["=", "+", "-", "@"]) {
		const out = toCsv([row({ synopsis: `${start}SUM(A1)` })]);
		expect(out).toContain(`,'${start}SUM(A1),abc`);
	}
	expect(toCsv([row({ synopsis: "a=b" })])).toContain(",a=b,abc");
});

it("leaves empty fields empty", () => {
	expect(toCsv([row({ classification: "", synopsis: "" })])).toContain("2026-01-02,,property,,abc");
});
