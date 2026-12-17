import { describe, expect, it } from "vitest";
import {
	columnTicks,
	formatTick,
	gapNote,
	labelSpot,
	monthTicks,
	runs,
	segmentLayout,
	textFits,
	textWidth,
	throughLabel,
	valueTicks,
} from "./scales";

const monthsFrom = (year: number, first: number, count: number) =>
	Array.from({ length: count }, (_, i) => {
		const m = first - 1 + i;
		return `${year + Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, "0")}`;
	});

describe("valueTicks", () => {
	it("starts at zero and ends at a round value at or above the maximum", () => {
		expect(valueTicks(412)).toEqual([0, 100, 200, 300, 400, 500]);
		expect(valueTicks(19)).toEqual([0, 5, 10, 15, 20]);
	});

	it("keeps only whole numbers for small counts", () => {
		expect(valueTicks(3)).toEqual([0, 1, 2, 3]);
		expect(valueTicks(0)).toEqual([0, 1]);
	});
});

describe("formatTick", () => {
	it("writes values in full under ten thousand and compact above", () => {
		expect(formatTick(2000, 4000)).toBe("2,000");
		expect(formatTick(20000, 30000)).toBe("20K");
		expect(formatTick(0, 30000)).toBe("0");
	});
});

describe("monthTicks", () => {
	const three = monthsFrom(2024, 1, 36);

	it("labels only the years on a narrow chart", () => {
		expect(monthTicks(three, 340).map(({ index, label }) => ({ index, label }))).toEqual([
			{ index: 0, label: "2024" },
			{ index: 12, label: "2025" },
			{ index: 24, label: "2026" },
		]);
	});

	it("adds quarters when each month has room", () => {
		const labels = monthTicks(three, 1000).map((t) => t.label);
		expect(labels.slice(0, 5)).toEqual(["2024", "Apr", "Jul", "Oct", "2025"]);
		expect(labels).toHaveLength(12);
	});

	it("labels every month on a short, wide series", () => {
		const labels = monthTicks(monthsFrom(2026, 1, 11), 1000).map((t) => t.label);
		expect(labels).toEqual([
			"2026",
			"Feb",
			"Mar",
			"Apr",
			"May",
			"Jun",
			"Jul",
			"Aug",
			"Sep",
			"Oct",
			"Nov",
		]);
	});

	it("names the first year of a series that starts mid-year", () => {
		expect(monthTicks(monthsFrom(2024, 3, 22), 340).map((t) => t.label)).toEqual(["2024", "2025"]);
		// January 2025 sits one month after the start, too close to share the axis with it, and the
		// year that the rest of the months belong to wins.
		expect(monthTicks(monthsFrom(2024, 12, 13), 200).map((t) => t.label)).toEqual(["2025"]);
	});

	// Labels are about 30px wide: centres closer than that would overlap.
	const apart = (ticks: { index: number }[], perMonth: number) =>
		ticks
			.slice(1)
			.every((t, i) => (t.index - (ticks[i] as { index: number }).index) * perMonth >= 32);

	it.each([
		[1, 2026, 6, 340],
		[2, 2026, 5, 340],
		[2, 2025, 12, 120],
		[6, 2026, 7, 340],
		[6, 2026, 7, 1000],
		[48, 2023, 1, 340],
		[48, 2023, 1, 120],
		[48, 2024, 7, 1000],
	])(
		"%i months from %i-%i at %ipx: first year labelled, nothing overlaps",
		(count, year, month, width) => {
			const months = monthsFrom(year, month, count);
			const ticks = monthTicks(months, width);
			expect(ticks[0]).toMatchObject({ index: 0, label: String(year) });
			expect(apart(ticks, width / count)).toBe(true);
			expect(ticks.every((t) => t.index < count)).toBe(true);
		},
	);

	// Each label's box on the axis, from where its point sits and how it is anchored there.
	const boxes = (months: string[], width: number) => {
		const step = width / (months.length - 1);
		return monthTicks(months, width).map((t) => {
			const w = textWidth(t.label);
			const x = t.index * step;
			const left = t.anchor === "start" ? x : t.anchor === "end" ? x - w : x - w / 2;
			return { left, right: left + w };
		});
	};

	it.each([300, 340, 420, 480, 520, 640, 1000])(
		"a series starting in December at %ipx: no two labels touch and none runs off the end",
		(width) => {
			for (const months of [monthsFrom(2025, 12, 13), monthsFrom(2024, 12, 25)]) {
				const laid = boxes(months, width);
				expect(laid.slice(1).every((b, i) => b.left >= (laid[i]?.right ?? 0) + 8)).toBe(true);
				expect(laid.every((b) => b.left >= 0 && b.right <= width)).toBe(true);
			}
		},
	);

	it("names the year a December start runs into, with no month label before it", () => {
		const labels = monthTicks(monthsFrom(2025, 12, 13), 340).map((t) => t.label);
		expect(labels).toContain("2026");
		expect(labels.slice(0, labels.indexOf("2026"))).toEqual([]);
		for (const width of [300, 360, 420]) {
			const ticks = monthTicks(monthsFrom(2025, 12, 13), width);
			const at = ticks.findIndex((t) => t.label === "2026");
			expect(at).toBeGreaterThanOrEqual(0);
			expect(ticks.slice(0, at).every((t) => /^\d{4}$/.test(t.label))).toBe(true);
		}
	});

	it("starts the first label at its point and ends one at the edge at its point", () => {
		const ticks = monthTicks(monthsFrom(2026, 1, 12), 1000);
		expect(ticks[0]?.anchor).toBe("start");
		expect(ticks.at(-1)).toMatchObject({ label: "Dec", anchor: "end" });
	});

	it("labels every other year when years are too close, counting from the first", () => {
		expect(monthTicks(monthsFrom(2023, 1, 48), 120).map((t) => t.label)).toEqual(["2023", "2025"]);
	});
});

describe("columnTicks", () => {
	const days = Array.from({ length: 30 }, (_, i) => String(i + 1));

	it("labels every column when there is room", () => {
		expect(columnTicks(days.slice(0, 7), 50)).toHaveLength(7);
	});

	it("labels the first day and each fifth on a narrow month", () => {
		expect(columnTicks(days, 10).map((t) => t.label)).toEqual([
			"1",
			"5",
			"10",
			"15",
			"20",
			"25",
			"30",
		]);
	});
});

describe("runs", () => {
	it("splits at a null and never treats it as zero", () => {
		expect(runs([3, null, 0, 4, null, null, 2])).toEqual([[0], [2, 3], [6]]);
		expect(runs([null, null])).toEqual([]);
	});
});

describe("gapNote", () => {
	it("names each run of months that no report covers", () => {
		const points = [
			{ month: "2024-11", count: 12 },
			{ month: "2024-12", count: null },
			{ month: "2025-01", count: null },
			{ month: "2025-02", count: 9 },
			{ month: "2025-03", count: null },
		];
		expect(gapNote(points)).toBe(
			"No published report covers December 2024 to January 2025 and March 2025, so the line has a gap there.",
		);
	});

	it("shortens a gap inside one year and says nothing when there is none", () => {
		const year = monthsFrom(2025, 1, 12).map((month) => ({ month, count: null }));
		expect(gapNote(year)).toBe(
			"No published report covers January to December 2025, so the line has a gap there.",
		);
		expect(gapNote([{ month: "2026-01", count: 4 }])).toBeNull();
	});
});

describe("segmentLayout", () => {
	it("fills the width exactly with 2px between parts and skips parts at zero", () => {
		const parts = segmentLayout([50, 0, 30, 20], 204);
		expect(parts.map((p) => p.index)).toEqual([0, 2, 3]);
		expect(parts.map((p) => p.width)).toEqual([100, 60, 40]);
		expect(parts.map((p) => p.x)).toEqual([0, 102, 164]);
	});

	it("draws nothing for an empty whole", () => {
		expect(segmentLayout([0, 0], 300)).toEqual([]);
	});
});

describe("labels", () => {
	it("writes a partial month's end date without the year", () => {
		expect(throughLabel("2026-12-15")).toBe("through 15 December");
	});

	it("says a long name does not fit a narrow part", () => {
		expect(textFits("Service and assistance", 60)).toBe(false);
		expect(textFits("Traffic", 200)).toBe(true);
	});
});

describe("labelSpot", () => {
	const text = "through 15 December";
	const area = { left: 40, right: 600, top: 0, bottom: 192 };
	const point = { x: 500, y: 100 };

	it("puts the label below and left of a point the line comes down to", () => {
		const line = [{ x: 300, y: 50 }, { x: 400, y: 60 }, point];
		expect(labelSpot(point, line, text, area)).toEqual({ x: 492, y: 120, anchor: "end" });
	});

	it("puts it above when the line comes up from below", () => {
		const line = [{ x: 300, y: 180 }, { x: 400, y: 170 }, point];
		expect(labelSpot(point, line, text, area)).toEqual({ x: 492, y: 88, anchor: "end" });
	});

	it("does not count a segment across a gap", () => {
		const line = [{ x: 350, y: 120 }, null, point];
		expect(labelSpot(point, line, text, area)).toEqual({ x: 492, y: 120, anchor: "end" });
	});

	it("leaves the label out when the line crosses every place for it", () => {
		const line = [{ x: 350, y: 40 }, { x: 420, y: 160 }, point];
		expect(labelSpot(point, line, text, { ...area, right: 510 })).toBeNull();
	});

	it("leaves the label out when the plot is too narrow to hold it", () => {
		const narrow = { x: 192, y: 100 };
		expect(labelSpot(narrow, [narrow], text, { ...area, left: 100, right: 200 })).toBeNull();
	});
});
