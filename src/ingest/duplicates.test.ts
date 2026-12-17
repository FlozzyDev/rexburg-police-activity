import { describe, expect, it } from "vitest";
import wordings from "../../test/fixtures/marked-duplicates.json?raw";
import { isMarkedDuplicate, MARKED_DUPLICATE_MAX_LENGTH } from "./duplicates";
import type { ReportRecord } from "./types";

// Every published wording of a row marked as a duplicate, and real rows that must be kept.
const { setAside, kept }: { setAside: ReportRecord[]; kept: ReportRecord[] } = JSON.parse(wordings);

describe("isMarkedDuplicate", () => {
	it("sets aside every wording the department uses for a duplicate or a row to delete", () => {
		expect(setAside.length).toBeGreaterThan(30);
		expect(setAside.filter((r) => !isMarkedDuplicate(r)).map((r) => r.synopsis)).toEqual([]);
	});

	it("keeps reports that only mention a deletion, and ordinary short notes", () => {
		expect(kept.filter(isMarkedDuplicate).map((r) => r.synopsis)).toEqual([]);
		expect(kept.some((r) => /deleted/.test(r.synopsis))).toBe(true);
	});

	it("matches whatever the case", () => {
		const row = { date: "2026-07-30", classification: "DEPARTMENT INFO", synopsis: "" };
		expect(isMarkedDuplicate({ ...row, synopsis: "DUPLICATE. PLEASE DELETE." })).toBe(true);
		expect(isMarkedDuplicate({ ...row, synopsis: "duplicate case #202603490" })).toBe(true);
		expect(isMarkedDuplicate({ ...row, synopsis: "Delete - did not need report." })).toBe(true);
	});

	it("keeps a row that goes on past a short note", () => {
		const note = "This is a duplicate of 202602554 and can be deleted.";
		const row = { date: "2026-07-30", classification: "DEPARTMENT INFO", synopsis: note };
		expect(isMarkedDuplicate(row)).toBe(true);
		const longer = `${note} ${"Police responded to a report of a theft. ".repeat(3)}`;
		expect(longer.length).toBeGreaterThan(MARKED_DUPLICATE_MAX_LENGTH);
		expect(isMarkedDuplicate({ ...row, synopsis: longer })).toBe(false);
	});

	it("keeps a row whose words only contain a pattern's letters elsewhere", () => {
		const row = {
			date: "2026-01-02",
			classification: "THEFT",
			synopsis: "Items were not deleted.",
		};
		expect(isMarkedDuplicate(row)).toBe(false);
		expect(isMarkedDuplicate({ ...row, synopsis: "" })).toBe(false);
	});
});
