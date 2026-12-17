import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MetaResponse, MonthResponse, ReportRow, YearData } from "../../../src/api/types";
import { forgetYears } from "../lib/dataset";
import { OVERVIEW } from "../overview/fixtures";
import { Month } from "./Month";

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	forgetYears();
});

const META: MetaResponse = {
	firstDate: "2024-01-01",
	lastDate: "2026-12-15",
	total: 1459,
	groups: [],
	classifications: [
		{ classification: "TRAFFIC ACCIDENT", group: "traffic", count: 900 },
		{ classification: "SECURITY CHECK", group: "service", count: 400 },
	],
	months: [
		{ month: "2024-01", count: 548 },
		{ month: "2026-10", count: 384 },
		{ month: "2026-11", count: 327 },
		{ month: "2026-12", count: 216 },
	],
	setAside: 0,
	lastChecked: null,
	lastUpdated: null,
};

const NOVEMBER: MonthResponse = {
	month: "2026-11",
	total: 327,
	partial: false,
	through: "2026-11-30",
	byGroup: [
		{ group: "service", count: 98 },
		{ group: "traffic", count: 92 },
	],
	topClassifications: [
		{ classification: "TRAFFIC ACCIDENT", group: "traffic", count: 76 },
		{ classification: "SECURITY CHECK", group: "service", count: 28 },
	],
	byWeekday: [{ weekday: 4, count: 60 }],
	byDay: [
		{ date: "2026-11-18", count: 9 },
		{ date: "2026-11-19", count: 22 },
	],
	busiestDay: { date: "2026-11-19", count: 22 },
	previousMonth: {
		month: "2026-10",
		throughDay: null,
		total: 384,
		change: -57,
		rises: [
			{
				classification: "CIVIL PROBLEM",
				group: "disturbances",
				count: 13,
				previous: 8,
				change: 5,
			},
		],
		falls: [
			{
				classification: "TRAFFIC ACCIDENT",
				group: "traffic",
				count: 76,
				previous: 87,
				change: -11,
			},
		],
	},
	sameMonthLastYear: null,
};

function serve(routes: Record<string, [unknown, number]>) {
	vi.stubGlobal(
		"fetch",
		vi.fn(async (path: string) => {
			const [body, status] = routes[path] ?? [{ error: "Not here." }, 404];
			return new Response(JSON.stringify(body), { status });
		}),
	);
}

const report = (n: number, date: string, group: string, classification: string): ReportRow => ({
	id: String(n),
	date,
	classification,
	group,
	synopsis: `Synopsis ${n}`,
});

// November's reports as its days count them (9 on the 18th, 22 on the 19th), and two in October.
const YEAR_2026: YearData = {
	year: "2026",
	months: [
		{
			month: "2026-10",
			reports: [
				report(1, "2026-10-02", "traffic", "TRAFFIC ACCIDENT"),
				report(2, "2026-10-20", "traffic", "TRAFFIC ACCIDENT"),
			],
		},
		{
			month: "2026-11",
			reports: [
				...Array.from({ length: 9 }, (_, i) =>
					report(30 + i, "2026-11-18", "service", "SECURITY CHECK"),
				),
				report(11, "2026-11-19", "service", "SECURITY CHECK"),
				...Array.from({ length: 21 }, (_, i) =>
					report(40 + i, "2026-11-19", "traffic", "TRAFFIC ACCIDENT"),
				),
			],
		},
	],
};

let where = "";
function Where() {
	where = useLocation().pathname;
	return null;
}

function open(path: string) {
	render(
		<MemoryRouter initialEntries={[path]}>
			<Where />
			<Routes>
				<Route path="months/:month" element={<Month />} />
				<Route path="*" element={null} />
			</Routes>
		</MemoryRouter>,
	);
}

describe("Month", () => {
	it("writes the month from its numbers", async () => {
		serve({ "/api/months/2026-11": [NOVEMBER, 200], "/api/meta": [META, 200] });
		open("/months/2026-11");
		expect(await screen.findByRole("heading", { level: 1, name: "November 2026" })).toBeTruthy();
		const lead = screen.getByText(/^The department recorded 327 reports/);
		expect(lead.textContent).toContain("57 fewer than October, which had 384: a fall of 15%.");
		expect(lead.textContent).toContain("There are no reports for November 2025 to compare with.");
		expect(screen.getByText("The busiest day was 19 November, with 22 reports.")).toBeTruthy();

		const falls = screen.getByRole("region", { name: /largest rises/ });
		const cells = within(falls)
			.getAllByRole("cell")
			.map((c) => c.textContent);
		expect(cells).toEqual([
			"CIVIL PROBLEM",
			"8",
			"13",
			"+5",
			"TRAFFIC ACCIDENT",
			"87",
			"76",
			"−11",
		]);
		expect(
			within(falls)
				.getAllByRole("columnheader")
				.map((c) => c.textContent),
		).toEqual(["Classification", "October", "November", "Change"]);

		expect(
			screen.getByRole("link", { name: "See these reports in Explore" }).getAttribute("href"),
		).toBe("/explore?from=2026-11-01&to=2026-11-30");
		expect(
			(await screen.findByRole("link", { name: "Previous month: October 2026" })).getAttribute(
				"href",
			),
		).toBe("/months/2026-10");
		expect(
			screen.getByRole("link", { name: "Next month: December 2026" }).getAttribute("href"),
		).toBe("/months/2026-12");
	});

	it("leaves out the changes table, and says why, when there is no month before", async () => {
		const january = { ...NOVEMBER, month: "2024-01", through: "2024-01-31", previousMonth: null };
		serve({ "/api/months/2024-01": [january, 200], "/api/meta": [META, 200] });
		open("/months/2024-01");
		expect(
			await screen.findByText(
				"There are no reports for December 2023, so there is nothing to set this month against.",
			),
		).toBeTruthy();
		expect(screen.queryByRole("region", { name: /largest/ })).toBeNull();
		expect(await screen.findByRole("link", { name: "Next month: October 2026" })).toBeTruthy();
		expect(screen.queryByRole("link", { name: /^Previous month/ })).toBeNull();
	});

	it("says plainly when a month has no records and shows the months that do", async () => {
		serve({
			"/api/months/2025-03": [{ error: "There are no records for 2025-03." }, 404],
			"/api/meta": [META, 200],
			"/api/overview": [OVERVIEW, 200],
		});
		open("/months/2025-03");
		expect(await screen.findByText(/^There are no reports for March 2025\./)).toBeTruthy();
		expect(await screen.findByRole("region", { name: "2025 not published" })).toBeTruthy();
		expect(screen.getByRole("link", { name: /^November 2026:/ }).getAttribute("href")).toBe(
			"/months/2026-11",
		);
	});

	it("shows the error, and no promise of a list, when the months cannot be loaded", async () => {
		serve({
			"/api/months/2025-03": [{ error: "There are no records for 2025-03." }, 404],
			"/api/overview": [{ error: "The data could not be read." }, 500],
		});
		open("/months/2025-03");
		expect((await screen.findByRole("alert")).textContent).toBe("The data could not be read.");
		expect(screen.getByText("There are no reports for March 2025.")).toBeTruthy();
		expect(screen.queryByText(/These months have reports/)).toBeNull();
	});

	it("says an address that is not a month is not found and links to the months", async () => {
		serve({});
		open("/months/abc");
		expect(await screen.findByRole("heading", { level: 1, name: "Page not found" })).toBeTruthy();
		expect(screen.getByRole("link", { name: "months page" }).getAttribute("href")).toBe("/months");
		expect(globalThis.fetch).not.toHaveBeenCalled();
	});

	it("heads the earlier column with the days a partial month is set against", async () => {
		const december = {
			...NOVEMBER,
			month: "2026-12",
			partial: true,
			through: "2026-12-15",
			previousMonth: {
				...(NOVEMBER.previousMonth as NonNullable<MonthResponse["previousMonth"]>),
				month: "2026-11",
				throughDay: 15,
			},
		};
		serve({ "/api/months/2026-12": [december, 200], "/api/meta": [META, 200] });
		open("/months/2026-12");
		const table = await screen.findByRole("region", { name: /largest rises/ });
		expect(
			within(table)
				.getAllByRole("columnheader")
				.map((c) => c.textContent),
		).toEqual(["Classification", "1 to 15 November", "December", "Change"]);
	});

	it("shows any other error as the API words it", async () => {
		serve({
			"/api/months/2026-11": [{ error: "The data could not be read." }, 500],
			"/api/meta": [META, 200],
		});
		open("/months/2026-11");
		expect((await screen.findByRole("alert")).textContent).toBe("The data could not be read.");
	});
});

describe("Month, from its reports", () => {
	const routes = {
		"/api/months/2026-11": [NOVEMBER, 200],
		"/api/meta": [META, 200],
		"/api/data/2026": [YEAR_2026, 200],
	} as Record<string, [unknown, number]>;

	it("draws each day as one square per report in its group's color and stamps the busiest", async () => {
		serve(routes);
		open("/months/2026-11");
		const days = await screen.findByRole("list", { name: "The days of November 2026" });
		const items = within(days).getAllByRole("listitem");
		expect(items).toHaveLength(30);
		// 1 November 2026 is a Sunday, the first column.
		expect(items[0]?.style.gridColumnStart).toBe("1");
		const busiest = screen.getByRole("listitem", {
			name: "19 November: 22 reports, the most on any day",
		});
		expect(within(busiest).getByText("Most")).toBeTruthy();
		await waitFor(() =>
			expect(
				[...busiest.querySelectorAll<HTMLElement>("[data-unit]")].map((u) => u.style.background),
			).toEqual(["var(--data-service)", ...Array(21).fill("var(--data-traffic)")]),
		);
		expect(screen.getByRole("listitem", { name: "18 November: 9 reports" })).toBeTruthy();
	});

	it("sets each group against the month before in words", async () => {
		serve(routes);
		open("/months/2026-11");
		expect(
			await screen.findByText("98 reports, 98 more than October, which had 0.", { exact: false }),
		).toBeTruthy();
		expect(
			screen.getByText("92 reports, 90 more than October, which had 2.", { exact: false }),
		).toBeTruthy();
	});

	it("links each frequent classification, with its seal, to the Field guide", async () => {
		serve(routes);
		open("/months/2026-11");
		const link = await screen.findByRole("link", { name: "TRAFFIC ACCIDENT" });
		expect(link.getAttribute("href")).toBe("/guide#traffic-accident");
		const item = link.closest("li") as HTMLElement;
		expect(within(item).getByText("76")).toBeTruthy();
		expect(within(item).getByRole("img")).toBeTruthy();
	});

	it("lists the month's reports a page at a time", async () => {
		serve(routes);
		open("/months/2026-11");
		expect(
			await screen.findByText(/^Reports 1 to 25 of 31, in date order/, { exact: false }),
		).toBeTruthy();
		expect(screen.getByText("Synopsis 30")).toBeTruthy();
		expect(screen.queryByText("Synopsis 1")).toBeNull();
		expect(screen.queryByText("Synopsis 60")).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "Later reports" }));
		expect(screen.getByText(/^Reports 26 to 31 of 31/)).toBeTruthy();
		expect(screen.getByText("Synopsis 60")).toBeTruthy();
		expect(screen.queryByText("Synopsis 30")).toBeNull();
		expect(
			(screen.getByRole("button", { name: "Later reports" }) as HTMLButtonElement).disabled,
		).toBe(true);
	});

	it("steps to the months on either side by arrow key, but not from inside a control", async () => {
		serve(routes);
		open("/months/2026-11");
		await screen.findByRole("link", { name: "Previous month: October 2026" });
		const input = document.createElement("input");
		document.body.append(input);
		fireEvent.keyDown(input, { key: "ArrowLeft" });
		expect(where).toBe("/months/2026-11");
		input.remove();
		fireEvent.keyDown(document.body, { key: "ArrowRight", ctrlKey: true });
		expect(where).toBe("/months/2026-11");
		fireEvent.keyDown(document.body, { key: "ArrowLeft" });
		expect(where).toBe("/months/2026-10");
	});

	it("leaves the arrows to a table's scrolling region and to anything that scrolls sideways", async () => {
		serve(routes);
		open("/months/2026-11");
		await screen.findByRole("link", { name: "Previous month: October 2026" });
		const region = screen.getByRole("region", { name: /largest rises/ });
		region.focus();
		fireEvent.keyDown(region, { key: "ArrowLeft" });
		expect(where).toBe("/months/2026-11");

		const wide = document.createElement("div");
		wide.tabIndex = 0;
		Object.defineProperty(wide, "scrollWidth", { value: 900 });
		Object.defineProperty(wide, "clientWidth", { value: 300 });
		document.body.append(wide);
		fireEvent.keyDown(wide, { key: "ArrowRight" });
		expect(where).toBe("/months/2026-11");
		wide.remove();
	});
});
