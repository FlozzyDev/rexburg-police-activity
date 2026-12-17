import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReportRow, YearData } from "../../../src/api/types";
import { forgetYears } from "../lib/dataset";
import { GROUPS } from "../lib/groups";
import { DECEMBER, META, NOVEMBER, OVERVIEW } from "../overview/fixtures";
import { Overview } from "./Overview";

class FixedSize {
	constructor(private readonly callback: ResizeObserverCallback) {}
	observe() {
		this.callback(
			[{ contentRect: { width: 800, height: 600 } } as ResizeObserverEntry],
			this as unknown as ResizeObserver,
		);
	}
	disconnect() {}
	unobserve() {}
}

// Lets a test say which step is crossing the reading line.
const watched: { callback: IntersectionObserverCallback; targets: Element[] }[] = [];
class Watcher {
	targets: Element[] = [];
	constructor(callback: IntersectionObserverCallback) {
		watched.push({ callback, targets: this.targets });
	}
	observe(target: Element) {
		this.targets.push(target);
	}
	disconnect() {}
	unobserve() {}
}

function reachStep(n: number) {
	act(() => {
		for (const w of watched) {
			const target = w.targets.find((t) => (t as HTMLElement).dataset.step === String(n));
			if (target) {
				w.callback(
					[{ target, isIntersecting: true } as unknown as IntersectionObserverEntry],
					{} as IntersectionObserver,
				);
			}
		}
	});
}

const row = (id: string, date: string, group: string): ReportRow => ({
	id,
	date,
	classification: "PUBLIC SERVICE",
	group,
	synopsis: "A resident asked for help.",
});

const year = (y: string, rows: ReportRow[]): YearData => ({
	year: y,
	months: [...new Set(rows.map((r) => r.date.slice(0, 7)))].map((month) => ({
		month,
		reports: rows.filter((r) => r.date.startsWith(month)),
	})),
});

const DATA: Record<string, unknown> = {
	"/api/data/2024": year("2024", [row("a", "2024-02-03", "traffic")]),
	"/api/data/2026": year("2026", [
		row("b", "2026-01-05", "traffic"),
		row("c", "2026-11-02", "service"),
		row("d", "2026-12-02", "traffic"),
	]),
};

const ROUTES: Record<string, unknown> = {
	"/api/overview": OVERVIEW,
	"/api/meta": META,
	"/api/months/2026-11": NOVEMBER,
	"/api/months/2026-12": DECEMBER,
};

// `pending` paths never answer, so a test can look at the page before they arrive.
function serve(routes: Record<string, unknown>, failing: string[] = [], pending: string[] = []) {
	vi.stubGlobal(
		"fetch",
		vi.fn(async (path: string) => {
			if (pending.some((p) => path.startsWith(p))) return new Promise<Response>(() => {});
			if (failing.some((p) => path.startsWith(p))) {
				return new Response(JSON.stringify({ error: "The database is not answering." }), {
					status: 500,
				});
			}
			const body = routes[path];
			if (body === undefined) return new Response("{}", { status: 404 });
			return new Response(JSON.stringify(body), { status: 200 });
		}),
	);
}

function reducedMotion(reduce: boolean) {
	vi.stubGlobal(
		"matchMedia",
		vi.fn((query: string) => ({
			matches: reduce && query.includes("reduce"),
			addEventListener() {},
			removeEventListener() {},
		})),
	);
}

const show = () =>
	render(
		<MemoryRouter>
			<Overview />
		</MemoryRouter>,
	);

beforeEach(() => {
	watched.length = 0;
	vi.stubGlobal("ResizeObserver", FixedSize);
	vi.stubGlobal("IntersectionObserver", Watcher);
	vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
	reducedMotion(false);
});

afterEach(() => {
	cleanup();
	forgetYears();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe("Overview before the reports arrive", () => {
	it("has the figure as its h1, the lead, the steps and the seven bands", async () => {
		serve(ROUTES, [], ["/api/data/"]);
		show();
		const h1 = await screen.findByRole("heading", { level: 1 });
		expect(h1.textContent).toBe("327reports in November 2026");
		expect(
			screen.getByText("That is 57 fewer than October, which had 384: a fall of 15%."),
		).toBeTruthy();
		expect(screen.getByText("The marks appear when the reports have loaded.")).toBeTruthy();
		expect(screen.queryByRole("application")).toBeNull();

		expect(document.querySelectorAll("[data-step]")).toHaveLength(6);
		expect(screen.getByText(/^The reports for 2025 were not published\./)).toBeTruthy();
		expect(
			screen.getByText(
				"By day of the week: Tuesday has the most reports, 1,513, and Sunday the fewest, 744.",
			),
		).toBeTruthy();

		const bands = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
		expect(bands).toEqual(GROUPS.map((g) => g.name));
		const service = within(document.getElementById("group-service") as HTMLElement);
		expect(service.getByText("1,317")).toBeTruthy();
		expect(service.getByText("About a third of all reports in that time.")).toBeTruthy();
		expect(service.getByRole("link", { name: "See these reports" }).getAttribute("href")).toBe(
			"/explore?from=2026-01-01&group=service",
		);
		expect((await service.findAllByRole("listitem")).map((li) => li.textContent)).toEqual([
			"PUBLIC SERVICE900",
			"SECURITY CHECK500",
			"AGENCY ASSIST400",
		]);
		expect(service.getByText("Most frequent, since January 2024")).toBeTruthy();
		expect(service.getByText("reports, 1 January to 15 December 2026")).toBeTruthy();
	});

	it("compares this month in its step and closes with the latest month's review", async () => {
		serve(ROUTES, [], ["/api/data/"]);
		show();
		expect(
			await screen.findByText(
				"There are 216 reports from 1 to 15 December 2026, 12 fewer than the first 15 days of November, which had 228: a fall of 5%.",
			),
		).toBeTruthy();
		expect(
			await screen.findByText(/^There are 327 reports for November 2026, 57 fewer than October/),
		).toBeTruthy();
		expect(
			screen.getByRole("link", { name: "Read the November 2026 review" }).getAttribute("href"),
		).toBe("/months/2026-11");
	});
});

describe("Overview with the reports", () => {
	it("draws the marks and moves them with the steps", async () => {
		serve({ ...ROUTES, ...DATA });
		show();
		const canvas = await screen.findByRole("application");
		expect(canvas.getAttribute("aria-label")).toMatch(/^4 marks, one for each report\./);
		expect(document.querySelector("[data-layout]")?.getAttribute("data-layout")).toBe("wall");
		reachStep(2);
		expect(document.querySelector("[data-layout]")?.getAttribute("data-layout")).toBe("groups");
		expect(
			screen.getByText(
				/^Gathered into the seven groups, the largest is Service and assistance: 3,312/,
			),
		).toBeTruthy();
		expect(screen.getAllByText("4 marks, one for each report.")).toHaveLength(1);
		const traffic = within(document.getElementById("group-traffic") as HTMLElement);
		expect(traffic.getByText("Most frequent, 1 January to 15 December 2026")).toBeTruthy();
		expect(traffic.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
			"PUBLIC SERVICE2",
		]);
		expect(screen.getByRole("button", { name: "Show as chart" })).toBeTruthy();
		const trend = screen.getAllByRole("img", { name: /^Traffic reports each month/ })[0];
		expect(trend?.getAttribute("aria-label")).toMatch(
			/January 2026, 1; February 2026, 0;.*December 2026 so far, 1\.$/,
		);
	});

	it("brings the hero's marks in as ink, then colour", async () => {
		serve({ ...ROUTES, ...DATA });
		const { container } = show();
		await waitFor(() => expect(container.querySelector('[data-colour="ink"]')).not.toBeNull());
		await waitFor(() => expect(container.querySelector('[data-colour="group"]')).not.toBeNull(), {
			timeout: 3000,
		});
	});

	it("under reduced motion swaps layouts without animating and shows colour at once", async () => {
		reducedMotion(true);
		serve({ ...ROUTES, ...DATA });
		const { container } = show();
		await screen.findByText("4 marks, one for each report.");
		await waitFor(() => expect(container.querySelector('[data-colour="group"]')).not.toBeNull());
		const frames = vi.spyOn(globalThis, "requestAnimationFrame");
		reachStep(3);
		expect(document.querySelector("[data-layout]")?.getAttribute("data-layout")).toBe("weekdays");
		expect(frames).not.toHaveBeenCalled();
	});

	it("animates the same move when motion is allowed", async () => {
		serve({ ...ROUTES, ...DATA });
		show();
		await screen.findByText("4 marks, one for each report.");
		const frames = vi.spyOn(globalThis, "requestAnimationFrame");
		reachStep(3);
		expect(frames).toHaveBeenCalled();
	});
});

describe("Overview when something fails", () => {
	it("keeps the hero and the bands and shows charts in the introduction when the reports fail", async () => {
		serve(ROUTES, ["/api/data/"]);
		show();
		expect(await screen.findByText("The reports could not be loaded.")).toBeTruthy();
		expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/^327/);
		expect(screen.getByRole("heading", { level: 3, name: "Reports each month" })).toBeTruthy();
		expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
		expect(screen.getAllByRole("link", { name: "See these reports" })).toHaveLength(7);
		expect(screen.queryByRole("application")).toBeNull();
	});

	it("shows the API's message when the overview fails", async () => {
		serve(ROUTES, ["/api/overview"]);
		show();
		const alert = await screen.findByRole("alert");
		expect(within(alert).getByText("The overview could not be loaded.")).toBeTruthy();
		expect(within(alert).getByText("The database is not answering.")).toBeTruthy();
		expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
	});

	it("says there are no reports when the overview is a 404", async () => {
		serve({});
		show();
		expect(await screen.findByText("There are no reports yet.")).toBeTruthy();
	});
});
