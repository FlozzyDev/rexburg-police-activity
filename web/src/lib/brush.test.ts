import { describe, expect, it } from "vitest";
import {
	dateAt,
	dragged,
	grabbed,
	monthBuckets,
	moved,
	resized,
	scaleFor,
	stepped,
	unpublishedRuns,
	weekBuckets,
	xOf,
} from "./brush";

// Ten days across 100 px from x = 20: each day is 10 px.
const TEN = { first: "2026-01-01", last: "2026-01-10" };
const s = scaleFor(TEN, 20, 100);

describe("pixels and days", () => {
	it("puts each day in a slot and snaps a pixel to the day under it", () => {
		expect(xOf(s, "2026-01-01")).toBe(20);
		expect(xOf(s, "2026-01-04")).toBe(50);
		expect(dateAt(s, 20)).toBe("2026-01-01");
		expect(dateAt(s, 29.9)).toBe("2026-01-01");
		expect(dateAt(s, 30)).toBe("2026-01-02");
		expect(dateAt(s, -50)).toBe("2026-01-01");
		expect(dateAt(s, 500)).toBe("2026-01-10");
	});

	it("selects from either direction of a drag", () => {
		expect(dragged(s, 75, 35)).toEqual({ from: "2026-01-02", to: "2026-01-06" });
		expect(dragged(s, 35, 75)).toEqual({ from: "2026-01-02", to: "2026-01-06" });
	});

	it("moves a selection by whole days and stops it at the ends, keeping its length", () => {
		const p = { from: "2026-01-03", to: "2026-01-05" };
		expect(moved(s, p, 2)).toEqual({ from: "2026-01-05", to: "2026-01-07" });
		expect(moved(s, p, 20)).toEqual({ from: "2026-01-08", to: "2026-01-10" });
		expect(moved(s, p, -20)).toEqual({ from: "2026-01-01", to: "2026-01-03" });
	});

	it("resizes one edge without crossing the other", () => {
		const p = { from: "2026-01-03", to: "2026-01-05" };
		expect(resized(p, "from", "2026-01-01")).toEqual({ from: "2026-01-01", to: "2026-01-05" });
		expect(resized(p, "from", "2026-01-09")).toEqual({ from: "2026-01-05", to: "2026-01-05" });
		expect(resized(p, "to", "2026-01-02")).toEqual({ from: "2026-01-03", to: "2026-01-03" });
	});

	it("tells a handle, the inside and the outside apart", () => {
		const p = { from: "2026-01-03", to: "2026-01-05" };
		// The selection runs from x 40 to x 70.
		expect(grabbed(s, p, 42, 6)).toBe("from");
		expect(grabbed(s, p, 66, 6)).toBe("to");
		expect(grabbed(s, p, 55, 6)).toBe("move");
		expect(grabbed(s, p, 95, 6)).toBe("new");
	});
});

describe("stepped", () => {
	const min = "2024-01-01";
	const max = "2026-12-15";
	it("moves a day on the arrows, a month on Page Up and Page Down", () => {
		expect(stepped("2026-03-31", "ArrowRight", min, max)).toBe("2026-04-01");
		expect(stepped("2026-03-01", "ArrowDown", min, max)).toBe("2026-02-28");
		expect(stepped("2026-03-31", "PageDown", min, max)).toBe("2026-02-28");
		expect(stepped("2026-01-15", "PageUp", min, max)).toBe("2026-02-15");
	});

	it("goes to the ends on Home and End and never past them", () => {
		expect(stepped("2026-06-01", "Home", min, max)).toBe(min);
		expect(stepped("2026-06-01", "End", min, max)).toBe(max);
		expect(stepped("2026-12-01", "PageUp", min, max)).toBe(max);
		expect(stepped("2024-01-01", "ArrowLeft", min, max)).toBe(min);
		expect(stepped("2026-06-01", "Tab", min, max)).toBe(null);
	});
});

describe("buckets", () => {
	const range = { first: "2024-12-20", last: "2026-01-09" };

	it("counts weeks from the first report, the unpublished year as null", () => {
		const weeks = weekBuckets(
			range,
			["2024-12-20", "2024-12-26", "2024-12-27", "2026-01-09"],
			["2024", "2026"],
		);
		expect(weeks[0]).toEqual({ from: "2024-12-20", to: "2024-12-26", count: 2 });
		expect(weeks[1]).toEqual({ from: "2024-12-27", to: "2025-01-02", count: 1 });
		expect(weeks[2]?.count).toBe(null);
		expect(weeks.at(-1)).toEqual({ from: "2026-01-09", to: "2026-01-09", count: 1 });
		expect(unpublishedRuns(weeks)).toEqual([{ from: "2025-01-03", to: "2025-12-25" }]);
	});

	it("counts months from the site's month counts, clipped to the reports' dates", () => {
		const months = monthBuckets(
			range,
			[
				{ month: "2024-12", count: 40 },
				{ month: "2026-01", count: 9 },
			],
			["2024", "2026"],
		);
		expect(months).toHaveLength(14);
		expect(months[0]).toEqual({ from: "2024-12-20", to: "2024-12-31", count: 40 });
		expect(months[1]).toEqual({ from: "2025-01-01", to: "2025-01-31", count: null });
		expect(months.at(-1)).toEqual({ from: "2026-01-01", to: "2026-01-09", count: 9 });
		expect(unpublishedRuns(months)).toEqual([{ from: "2025-01-01", to: "2025-12-31" }]);
	});
});
