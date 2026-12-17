import { describe, expect, it } from "vitest";
import { OVERVIEW } from "../overview/fixtures";
import { partialMonths } from "../overview/steps";
import { exploreLink, monthBefore, monthWall, neighbours, yearBefore } from "./months";

const MONTHS = [
	{ month: "2024-01", count: 548 },
	{ month: "2024-12", count: 368 },
	{ month: "2026-01", count: 352 },
	{ month: "2026-02", count: 313 },
];

describe("calendar steps", () => {
	it("steps back over a year end", () => {
		expect(monthBefore("2026-01")).toBe("2025-12");
		expect(monthBefore("2026-11")).toBe("2026-10");
		expect(yearBefore("2026-11")).toBe("2025-11");
	});

	it("links to Explore over the whole month", () => {
		expect(exploreLink("2026-12")).toBe("/explore?from=2026-12-01&to=2026-12-31");
		expect(exploreLink("2028-02")).toBe("/explore?from=2028-02-01&to=2028-02-29");
	});
});

describe("neighbours", () => {
	it("skips a gap to the nearest month with records", () => {
		expect(neighbours(MONTHS, "2026-01")).toEqual({ previous: "2024-12", next: "2026-02" });
		expect(neighbours(MONTHS, "2024-01")).toEqual({ previous: null, next: "2024-12" });
		expect(neighbours(MONTHS, "2025-03")).toEqual({ previous: "2024-12", next: "2026-01" });
	});
});

describe("monthWall", () => {
	const wall = monthWall(OVERVIEW.byMonth, OVERVIEW.currentMonth, partialMonths(OVERVIEW));

	it("runs oldest first with the unpublished year as one entry", () => {
		expect(wall.map((y) => [y.year, y.published])).toEqual([
			["2024", true],
			["2025", false],
			["2026", true],
		]);
		const [first, , last] = wall;
		expect(first?.published && first.tiles.map((t) => t.month)).toEqual(
			Array.from({ length: 12 }, (_, i) => `2024-${String(i + 1).padStart(2, "0")}`),
		);
		expect(first?.published && [first.total, first.through]).toEqual([5026, null]);
		expect(last?.published && [last.total, last.through]).toEqual([4041, "2026-12-15"]);
	});

	it("marks the month under way with its last day and leaves it out of the stamps", () => {
		const tiles = wall.flatMap((y) => (y.published ? y.tiles : []));
		const december = tiles.find((t) => t.month === "2026-12");
		expect(december).toEqual({
			month: "2026-12",
			count: 216,
			through: "2026-12-15",
			stamp: null,
			scale: 216 / 612,
		});
		expect(tiles.filter((t) => t.through !== null)).toHaveLength(1);
		expect(tiles.filter((t) => t.stamp).map((t) => [t.month, t.stamp])).toEqual([
			["2024-02", "most"],
			["2026-08", "fewest"],
		]);
	});

	it("stamps every month of a tie, and never a month the data may not cover whole", () => {
		const byMonth = [
			{ month: "2026-01", count: 900 },
			{ month: "2026-02", count: 50 },
			{ month: "2026-03", count: 80 },
			{ month: "2026-04", count: 50 },
			{ month: "2026-05", count: 80 },
			{ month: "2026-06", count: 10 },
		];
		const current = { month: "2026-06", through: "2026-06-03" };
		const tiles = monthWall(byMonth, current, new Set(["2026-01", "2026-06"])).flatMap((y) =>
			y.published ? y.tiles : [],
		);
		expect(tiles.map((t) => t.stamp)).toEqual([null, "fewest", "most", "fewest", "most", null]);
		expect(tiles[0]?.scale).toBe(1);
	});

	it("has nothing to show without a published month", () => {
		expect(monthWall([{ month: "2025-01", count: null }], null, new Set())).toEqual([]);
	});
});
