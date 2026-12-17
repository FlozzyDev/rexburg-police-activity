import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { GroupCount } from "../../../src/api/types";
import { GROUPS, groupInfo, inGroupOrder } from "../lib/groups";
import { BarList, barListTable, ranked } from "./BarList";
import { Columns } from "./Columns";
import { groupBars, weekdayColumns } from "./items";
import { ShareBar, shareLayout } from "./ShareBar";
import { markedPoints, TimeSeries, unpublishedBands, unpublishedLabel } from "./TimeSeries";
import { UnitSquares } from "./UnitSquares";

afterEach(cleanup);

const FRAME = { title: "Records each month", source: "Source: test." };

const tableCells = () =>
	within(screen.getByRole("table"))
		.getAllByRole("row")
		.slice(1)
		.map((row) =>
			within(row)
				.getAllByRole("cell")
				.map((cell) => cell.textContent),
		);

describe("TimeSeries", () => {
	const points = [
		{ month: "2024-11", count: 10 },
		{ month: "2024-12", count: null },
		{ month: "2025-01", count: 12 },
		{ month: "2025-02", count: 14 },
	];

	it("leaves a gap for a month with no report instead of a point at zero", () => {
		const { container } = render(<TimeSeries {...FRAME} points={points} />);
		const line = container.querySelector("path");
		expect(line?.getAttribute("d")?.match(/M/g)).toHaveLength(2);
		const cx = [...container.querySelectorAll("rect[data-mark]")].map((c) =>
			Number(c.getAttribute("data-x")),
		);
		// Three markers for months 0, 2 and 3: the step skipped over month 1 is twice the last one.
		expect(cx).toHaveLength(3);
		const [first = 0, second = 0, third = 0] = cx;
		expect(second - first).toBeCloseTo(2 * (third - second));
		expect(
			screen.getByText(/^No published report covers December 2024,/, { selector: "p" }),
		).toBeTruthy();
	});

	it("draws a partial last month apart from the whole months and says so", () => {
		const { container } = render(
			<TimeSeries {...FRAME} points={points} partialThrough="2025-02-15" />,
		);
		const paths = [...container.querySelectorAll("path")].map((p) => p.getAttribute("d"));
		expect(paths).toHaveLength(2);
		const lastX = [...container.querySelectorAll("rect[data-mark]")].at(-1)?.getAttribute("data-x");
		expect(paths[0]).not.toContain(`${lastX},`);
		expect(paths[1]).toContain(`L${lastX},`);
		expect(screen.getAllByText("through 15 February").length).toBeGreaterThan(0);
	});

	it("draws a partial month after a gap as a lone hollow point, joined to nothing", () => {
		const gapped = [
			{ month: "2024-10", count: 9 },
			{ month: "2024-11", count: 10 },
			{ month: "2024-12", count: null },
			{ month: "2025-01", count: 6 },
		];
		const { container } = render(
			<TimeSeries {...FRAME} points={gapped} partialThrough="2025-01-15" />,
		);
		const paths = [...container.querySelectorAll("path")].map((p) => p.getAttribute("d") ?? "");
		expect(paths).toHaveLength(1);
		const circles = [...container.querySelectorAll("rect[data-mark]")];
		const lastX = circles.at(-1)?.getAttribute("data-x");
		expect(paths[0]?.match(/M/g)).toHaveLength(1);
		expect(paths[0]).not.toContain(`${lastX},`);
		const fills = circles.map((c) => c.getAttribute("class"));
		expect(new Set(fills.slice(0, -1)).size).toBe(1);
		expect(fills.at(-1)).not.toBe(fills[0]);
		expect(screen.getAllByText("through 15 January").length).toBeGreaterThan(0);
	});

	it("shows the same numbers as a table, with the gap and the partial month written out", () => {
		render(<TimeSeries {...FRAME} points={points} partialThrough="2025-02-15" />);
		fireEvent.click(screen.getByRole("button", { name: "Show as table" }));
		expect(tableCells()).toEqual([
			["November 2024", "10"],
			["December 2024", "No report"],
			["January 2025", "12"],
			["February 2025", "14 (through 15 February)"],
		]);
		fireEvent.click(screen.getByRole("button", { name: "Show as chart" }));
		expect(screen.queryByRole("table")).toBeNull();
	});

	it("draws a year no report covers as one hatched band named on the chart", () => {
		const year = [
			{ month: "2024-12", count: 30 },
			...Array.from({ length: 12 }, (_, i) => ({
				month: `2025-${String(i + 1).padStart(2, "0")}`,
				count: null,
			})),
			{ month: "2026-01", count: 28 },
		];
		const { container } = render(<TimeSeries {...FRAME} points={year} />);
		const bands = container.querySelectorAll("[data-unpublished]");
		expect(bands).toHaveLength(1);
		expect(bands[0]?.textContent).toBe("not published");
	});

	it("names a one-month band above the plot, so it is never read as a bar", () => {
		const months = Array.from({ length: 24 }, (_, i) => ({
			month: `${2024 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`,
			count: i === 9 ? null : 300,
		}));
		const { container } = render(<TimeSeries {...FRAME} points={months} />);
		const band = container.querySelector("[data-unpublished]");
		const rect = band?.querySelector("rect");
		const label = band?.querySelector("text");
		expect(label?.textContent).toBe("not published");
		expect(Number(rect?.getAttribute("width"))).toBeLessThan(60);
		expect(Number(label?.getAttribute("y"))).toBeLessThan(Number(rect?.getAttribute("y")));
		expect(label?.getAttribute("x")).toBe(rect?.getAttribute("x"));
		expect(rect?.getAttribute("class")).toBeNull();
	});

	it("puts the label of a narrow band near the end against the band's right edge", () => {
		expect(unpublishedLabel({ x: 600, width: 20 }, 640)).toEqual({
			x: 620,
			y: 16,
			textAnchor: "end",
		});
		expect(unpublishedLabel({ x: 100, width: 200 }, 640)).toEqual({
			x: 200,
			y: 40,
			textAnchor: "middle",
		});
	});

	it("runs a band from halfway before its first month to halfway after its last, inside the plot", () => {
		const x = (i: number) => 40 + i * 20;
		const values = [null, 5, null, null, 7, null];
		expect(unpublishedBands(values, x, 20, { left: 40, right: 140 })).toEqual([
			{ from: 0, x: 40, width: 10 },
			{ from: 2, x: 70, width: 40 },
			{ from: 5, x: 130, width: 10 },
		]);
	});

	it("marks only lone points and the last when points are close together", () => {
		expect([...markedPoints([1, 2, null, 3, null, 4, 5], 6)]).toEqual([3, 6]);
		expect([...markedPoints([1, null, 2], 20)]).toEqual([0, 2]);
	});

	it("shows the exact figure on keyboard focus", () => {
		const { container } = render(<TimeSeries {...FRAME} points={points} />);
		const marks = container.querySelectorAll("rect[aria-label]");
		expect([...marks].map((m) => m.getAttribute("tabindex"))).toEqual(["0", "-1", "0", "0"]);
		fireEvent.focus(marks[2] as Element);
		expect(screen.getByText("12 reports")).toBeTruthy();
	});
});

describe("BarList", () => {
	const byGroup: GroupCount[] = [
		{ group: "other", count: 40 },
		{ group: "traffic", count: 300 },
		{ group: "people", count: 20 },
		{ group: "service", count: 900 },
	];

	it("ranks the bars and writes each figure beside its bar", () => {
		render(<BarList {...FRAME} items={groupBars(byGroup)} total={1260} colour="group" />);
		const rows = screen.getAllByRole("listitem");
		expect(rows.map((r) => r.textContent)).toEqual([
			"Service and assistance900",
			"Traffic300",
			"Other40",
			"Offenses against people20",
		]);
	});

	it("has the same numbers in its table view", () => {
		const items = groupBars(byGroup);
		render(<BarList {...FRAME} items={items} total={1260} colour="group" />);
		const figures = screen.getAllByRole("listitem").map((r) => r.lastChild?.textContent);
		fireEvent.click(screen.getByRole("button", { name: "Show as table" }));
		const cells = tableCells();
		expect(cells.map((c) => c[1])).toEqual(figures);
		expect(cells[0]).toEqual(["Service and assistance", "900", "71%"]);
	});

	it("keeps each group's colour whatever the data and its rank", () => {
		const colours = (rows: GroupCount[]) =>
			Object.fromEntries(
				barListTable(groupBars(rows), "group").rows.map((r) => [
					r.key,
					groupInfo(r.group ?? "").color,
				]),
			);
		const before = colours(byGroup);
		const after = colours(byGroup.filter((g) => g.group !== "service"));
		expect(after.traffic).toBe(before.traffic);
		expect(before.traffic).toBe("var(--data-traffic)");
		expect(before.other).toBe("var(--data-other)");
		expect(ranked(groupBars(byGroup)).map((b) => b.key)).toEqual([
			"service",
			"traffic",
			"other",
			"people",
		]);
	});

	it("shows the empty state without a table control", () => {
		render(<BarList {...FRAME} items={[]} colour="ink" empty="No reports match these filters." />);
		expect(screen.getByText("No reports match these filters.")).toBeTruthy();
		expect(screen.queryByRole("button")).toBeNull();
	});
});

describe("UnitSquares", () => {
	it("draws one square for each report and keeps the figure in its table", () => {
		const items = [
			{ key: "a", label: "ASSAULT", value: 3, group: "people" },
			{ key: "b", label: "ROBBERY", value: 1, group: "people" },
		];
		const { container } = render(<UnitSquares {...FRAME} items={items} colour="group" />);
		const rows = screen.getAllByRole("listitem");
		expect(rows.map((r) => r.querySelectorAll("[data-unit]").length)).toEqual([3, 1]);
		expect(rows.map((r) => r.getAttribute("aria-label"))).toEqual([
			"ASSAULT: 3 reports",
			"ROBBERY: 1 report",
		]);
		expect(container.querySelector("[data-unit]")?.getAttribute("style")).toContain(
			"var(--data-people)",
		);
		fireEvent.click(screen.getByRole("button", { name: "Show as table" }));
		expect(tableCells()).toEqual([
			["ASSAULT", "3"],
			["ROBBERY", "1"],
		]);
	});
});

describe("ShareBar", () => {
	it("lays the groups out in the fixed order, not by size or input order", () => {
		const parts: GroupCount[] = [
			{ group: "people", count: 50 },
			{ group: "service", count: 10 },
			{ group: "traffic", count: 40 },
		];
		const laid = shareLayout(parts, 600);
		expect(laid.map((s) => s.group.id)).toEqual(["service", "traffic", "people"]);
		expect(laid.map((s) => s.share)).toEqual(["10%", "40%", "50%"]);
		expect(laid.map((s) => s.labelled)).toEqual([false, true, true]);
	});

	it("puts the parts too small to name in a legend with their share", () => {
		render(
			<ShareBar
				{...FRAME}
				parts={[
					{ group: "service", count: 95 },
					{ group: "welfare", count: 5 },
				]}
			/>,
		);
		const legend = screen.getByRole("list", { name: "Groups too small to name on the bar" });
		expect(legend.textContent).toBe("Welfare and health 5%");
	});
});

describe("Columns", () => {
	it("labels only the largest column and lists every weekday in the table", () => {
		const items = weekdayColumns([
			{ weekday: 1, count: 30 },
			{ weekday: 5, count: 44 },
		]);
		const { container } = render(<Columns {...FRAME} items={items} nameHeading="Day" />);
		const figures = [...container.querySelectorAll("g[aria-label] text")].map((t) => t.textContent);
		expect(figures).toEqual(["44"]);
		fireEvent.click(screen.getByRole("button", { name: "Show as table" }));
		expect(tableCells().map((c) => c[1])).toEqual(["0", "30", "0", "0", "0", "44", "0"]);
	});
});

describe("groups", () => {
	it("keeps the design's order and colours, and shows an unknown group as Other", () => {
		expect(GROUPS.map((g) => g.id)).toEqual([
			"service",
			"traffic",
			"property",
			"disturbances",
			"welfare",
			"people",
			"other",
		]);
		expect(GROUPS.every((g) => g.color === `var(--data-${g.id})`)).toBe(true);
		expect(groupInfo("nonsense").id).toBe("other");
		expect(
			inGroupOrder([{ group: "other" }, { group: "welfare" }, { group: "service" }]).map(
				(r) => r.group,
			),
		).toEqual(["service", "welfare", "other"]);
	});
});
