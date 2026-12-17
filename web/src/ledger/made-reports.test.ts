import { expect, it } from "vitest";
import { made } from "./made-reports";

it("makes reports on every day of the span, in date order", () => {
	const rows = made("2024-02-27", "2024-03-02", () => 2);
	expect(rows.map((r) => r.date)).toEqual([
		"2024-02-27",
		"2024-02-27",
		"2024-02-28",
		"2024-02-28",
		"2024-02-29",
		"2024-02-29",
		"2024-03-01",
		"2024-03-01",
		"2024-03-02",
		"2024-03-02",
	]);
	expect(made("2024-12-31", "2025-01-01", () => 1).map((r) => r.date)).toEqual([
		"2024-12-31",
		"2025-01-01",
	]);
});
