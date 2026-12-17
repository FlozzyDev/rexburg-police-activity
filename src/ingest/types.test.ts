import { expect, test } from "vitest";
import type { ReportRecord } from "./types";

test("a ReportRecord has date, classification and synopsis", () => {
	const record: ReportRecord = { date: "2024-01-02", classification: "THEFT", synopsis: "" };
	expect(Object.keys(record).sort()).toEqual(["classification", "date", "synopsis"]);
});
