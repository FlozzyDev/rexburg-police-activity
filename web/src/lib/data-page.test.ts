import { describe, expect, it } from "vitest";
import type { ReportRow, StatusResponse } from "../../../src/api/types";
import { byteLength, downloadFiles, excerpt, formatSize, statusSentences } from "./data-page";
import { fileBody } from "./download";

describe("formatSize", () => {
	it("writes bytes, then whole kilobytes, then megabytes to one place", () => {
		expect(formatSize(1)).toBe("1 byte");
		expect(formatSize(999)).toBe("999 bytes");
		expect(formatSize(1000)).toBe("1 KB");
		expect(formatSize(829_640)).toBe("830 KB");
		expect(formatSize(999_499)).toBe("999 KB");
		expect(formatSize(999_600)).toBe("1.0 MB");
		expect(formatSize(1_436_000)).toBe("1.4 MB");
	});
});

const row = (id: string, date: string): ReportRow => ({
	id,
	date,
	classification: "THEFT",
	group: "property",
	synopsis: "A bicycle was taken.",
});

describe("downloadFiles", () => {
	const months = [
		{ month: "2024-03", count: 2 },
		{ month: "2026-01", count: 1 },
	];
	const range = { first: "2024-03-02", last: "2026-01-09" };
	const y2024 = [row("a", "2024-03-02"), row("b", "2024-03-05")];
	const y2026 = [row("c", "2026-01-09")];
	const stamp = "2026-12-16T00:00:00.000Z";

	it("counts from the months and has no sizes while nothing is in the browser", () => {
		const files = downloadFiles(months, range, new Map(), stamp);
		expect(files.map((c) => [c.id, c.rows, c.sizes])).toEqual([
			["all", 3, null],
			["2024", 2, null],
			["2026", 1, null],
		]);
	});

	it("sizes a year that is in the browser, and every report only when all years are", () => {
		const some = downloadFiles(months, range, new Map([["2024", y2024]]), stamp);
		expect(some.map((c) => c.sizes === null)).toEqual([true, false, true]);
		expect(some[1]?.sizes).toEqual({
			csv: fileBody("csv", y2024, stamp).size,
			json: fileBody("json", y2024, stamp).size,
		});
		const all = downloadFiles(
			months,
			range,
			new Map([
				["2024", y2024],
				["2026", y2026],
			]),
			stamp,
		);
		expect(all[0]?.sizes?.csv).toBe(fileBody("csv", [...y2024, ...y2026], stamp).size);
	});

	it("names a year's file by the dates the data has in it", () => {
		const [all, a, b] = downloadFiles(months, range, new Map(), stamp);
		expect(all?.name("csv")).toBe("rexburg-police-activity-all-all.csv");
		expect(a?.name("json")).toBe("rexburg-police-activity-2024-03-02-2024-12-31.json");
		expect(b?.name("csv")).toBe("rexburg-police-activity-2026-01-01-2026-01-09.csv");
	});
});

describe("excerpt", () => {
	it("sets JSON out over lines and counts the lines left out", () => {
		const { text, more } = excerpt('{"a":1,"b":[1,2]}', 3);
		expect(text).toBe('{\n  "a": 1,\n  "b": [');
		expect(more).toBe(4);
	});

	it("shows other text as it came", () => {
		expect(excerpt("not json", 5)).toEqual({ text: "not json", more: 0 });
	});
});

describe("byteLength", () => {
	it("counts bytes, not characters", () => {
		expect(byteLength("ab")).toBe(2);
		expect(byteLength("…")).toBe(3);
	});
});

describe("statusSentences", () => {
	const file = (status: string) => ({
		label: "f",
		url: `https://example.test/${status}${Math.random()}`,
		from: null,
		to: null,
		firstDate: null,
		lastDate: null,
		newClassifications: [],
		possibleClassifications: [],
		markedDuplicates: 0,
		statedTotal: null,
		status,
		lastRead: null,
	});

	it("says when the page was checked, what is held and when reports were added", () => {
		const status: StatusResponse = {
			lastCheck: "2026-12-14T14:00:02.000Z",
			lastIngest: "2026-12-14T14:03:10.000Z",
			files: [file("ok"), file("ok"), file("refused")],
		};
		expect(statusSentences(status)).toEqual([
			"The site last checked the department's page on 14 December 2026.",
			"It holds 3 files from that page: 2 read and 1 refused because it did not pass the checks.",
			"Reports were last added on 14 December 2026.",
		]);
	});

	it("says so when no check is recorded", () => {
		expect(statusSentences({ lastCheck: null, lastIngest: null, files: [file("ok")] })).toEqual([
			"No check of the department's page has been recorded yet.",
			"It holds 1 file from that page, all read.",
		]);
	});
});
