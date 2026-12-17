import { expect, test } from "vitest";
import { fnv1a64, recordId, recordKey } from "./identity";

const accident = {
	date: "2026-01-05",
	classification: "TRAFFIC ACCIDENT",
	synopsis: "Two vehicle accident, no injuries.",
};

test("fnv1a64 matches the published FNV-1a 64-bit test values", () => {
	expect(fnv1a64("")).toBe("cbf29ce484222325");
	expect(fnv1a64("a")).toBe("af63dc4c8601ec8c");
	expect(fnv1a64("foobar")).toBe("85944171f73967e8");
});

test("recordKey ignores case and whitespace differences", () => {
	const messy = {
		date: "2026-01-05",
		classification: " traffic  accident",
		synopsis: "Two  vehicle\naccident, NO injuries. ",
	};
	expect(recordKey(messy)).toBe(recordKey(accident));
	expect(recordKey(accident)).toBe(
		"2026-01-05\u001fTRAFFIC ACCIDENT\u001fTWO VEHICLE ACCIDENT, NO INJURIES.",
	);
});

test("recordKey keeps the three fields apart", () => {
	const a = { date: "2026-01-05", classification: "A B", synopsis: "C" };
	const b = { date: "2026-01-05", classification: "A", synopsis: "B C" };
	expect(recordKey(a)).not.toBe(recordKey(b));
});

test("recordId is 16 hex characters, stable, and differs by occurrence and field", () => {
	const first = recordId(accident, 1);
	expect(first).toMatch(/^[0-9a-f]{16}$/);
	expect(recordId({ ...accident }, 1)).toBe(first);
	expect(recordId(accident, 2)).not.toBe(first);
	expect(recordId({ ...accident, date: "2026-01-06" }, 1)).not.toBe(first);
	expect(recordId({ ...accident, synopsis: "" }, 1)).not.toBe(first);
});
