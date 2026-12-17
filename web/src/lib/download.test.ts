import { describe, expect, it } from "vitest";
import type { ReportRow } from "../../../src/api/types";
import { downloadName, fileBody } from "./download";

const ROWS: ReportRow[] = [
	{
		id: "a1",
		date: "2026-11-01",
		classification: "THEFT",
		group: "property",
		synopsis: "=SUM(A1)",
	},
	{ id: "a2", date: "2026-11-02", classification: "", group: "other", synopsis: 'Said "hi", left' },
];

describe("downloadName", () => {
	it("names the file by its dates, or all where a date is open", () => {
		expect(downloadName({ from: "2026-11-01", to: "2026-11-30" }, "csv")).toBe(
			"rexburg-police-activity-2026-11-01-2026-11-30.csv",
		);
		expect(downloadName({}, "json")).toBe("rexburg-police-activity-all-all.json");
	});
});

describe("fileBody", () => {
	it("writes CSV with the formula guard, one line a report", async () => {
		const blob = fileBody("csv", ROWS, "2026-12-16T00:00:00.000Z");
		expect(blob.type).toBe("text/csv;charset=utf-8");
		expect(await blob.text()).toBe(
			'date,classification,group,synopsis,id\r\n2026-11-01,THEFT,property,\'=SUM(A1),a1\r\n2026-11-02,,other,"Said ""hi"", left",a2\r\n',
		);
	});

	it("writes JSON with the source, the time and the count", async () => {
		const blob = fileBody("json", ROWS, "2026-12-16T00:00:00.000Z");
		expect(JSON.parse(await blob.text())).toEqual({
			source: "https://www.rexburg.org/o/police/page/police-activity-summary",
			retrieved: "2026-12-16T00:00:00.000Z",
			total: 2,
			records: ROWS,
		});
	});
});
