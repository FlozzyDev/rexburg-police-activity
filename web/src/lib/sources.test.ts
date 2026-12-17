import { describe, expect, it } from "vitest";
import type { SourceFileStatus } from "../../../src/api/types";
import { filesInDateOrder } from "./sources";

describe("filesInDateOrder", () => {
	const file = (label: string, from: string | null): SourceFileStatus => ({
		label,
		url: `https://example.test/${label}`,
		from,
		to: from,
		firstDate: from,
		lastDate: from,
		newClassifications: [],
		possibleClassifications: [],
		markedDuplicates: 0,
		statedTotal: 1,
		status: "ok",
		lastRead: null,
	});

	it("puts the oldest dates first and unknown dates last", () => {
		const files = [file("May", "2026-05-01"), file("Unknown", null), file("2024", "2024-01-01")];
		expect(filesInDateOrder(files).map((f) => f.label)).toEqual(["2024", "May", "Unknown"]);
	});
});
