import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TransitionRouter } from "../components/TransitionRouter";
import { forgetYears } from "../lib/dataset";
import { META, NOVEMBER, OVERVIEW } from "../overview/fixtures";
import { Month } from "./Month";
import { Months } from "./Months";

const doc = document as unknown as {
	startViewTransition?: (update: () => Promise<void>) => { finished: Promise<void> };
};

let requested: string[] = [];

beforeEach(() => {
	requested = [];
	vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
	vi.stubGlobal(
		"fetch",
		vi.fn(async (path: string) => {
			requested.push(path);
			const routes: Record<string, unknown> = {
				"/api/overview": OVERVIEW,
				"/api/meta": META,
				"/api/months/2026-11": NOVEMBER,
			};
			const body = routes[path];
			return new Response(JSON.stringify(body ?? { error: "Not here." }), {
				status: body ? 200 : 404,
			});
		}),
	);
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	forgetYears();
	delete doc.startViewTransition;
	window.history.replaceState(null, "", "/");
});

// Every view-transition name in the page, as the browser would collect them.
function names(): string[] {
	return [...document.querySelectorAll<HTMLElement>("[style]")]
		.map((e) => e.style.getPropertyValue("view-transition-name"))
		.filter((n) => n !== "" && n !== "none");
}

describe("Months wall", () => {
	it("shows every month by year, oldest first, with the unpublished year as one band", async () => {
		render(
			<MemoryRouter initialEntries={["/months"]}>
				<Months />
			</MemoryRouter>,
		);
		const headings = await screen.findAllByRole("heading", { level: 2 });
		expect(headings.map((h) => h.textContent)).toEqual(["2024", "2026"]);
		expect(screen.getByText("5,026 reports")).toBeTruthy();
		expect(screen.getByText("4,041 reports, through 15 December")).toBeTruthy();

		const band = screen.getByRole("region", { name: "2025 not published" });
		expect(within(band).queryAllByRole("link")).toEqual([]);
		const links = screen.getAllByRole("link");
		expect(links).toHaveLength(24);
		expect(links[0]?.getAttribute("href")).toBe("/months/2024-01");
		expect(links[23]?.getAttribute("href")).toBe("/months/2026-12");
		expect(links.map((l) => l.getAttribute("aria-label"))).toContain(
			"December 2026: 216 reports, so far, through 15 December",
		);
		expect(links.map((l) => l.getAttribute("aria-label"))).toContain(
			"February 2024: 612 reports, the most in any whole month",
		);
		expect(links.map((l) => l.getAttribute("aria-label"))).toContain(
			"August 2026: 308 reports, the fewest in any whole month",
		);
		expect(screen.getAllByText("Most reports")).toHaveLength(1);
		expect(screen.getAllByText("Fewest reports")).toHaveLength(1);
		// Outside a page change nothing carries a name.
		expect(names()).toEqual([]);
	});
});

describe("A month tile becoming its page", () => {
	function app() {
		return (
			<TransitionRouter>
				<Routes>
					<Route path="months" element={<Months />} />
					<Route path="months/:month" element={<Month />} />
				</Routes>
			</TransitionRouter>
		);
	}

	it("names only that tile and its figure, asks for the month before the change ends, and keeps the direction", async () => {
		const updates: (() => Promise<void>)[] = [];
		let finish: () => void = () => undefined;
		doc.startViewTransition = (update) => {
			updates.push(update);
			return { finished: new Promise<void>((resolve) => (finish = resolve)) };
		};
		window.history.replaceState(null, "", "/months");
		render(app());
		const tile = await screen.findByRole("link", { name: /^November 2026:/ });

		fireEvent.click(tile);
		// The old page, about to be pictured: one tile named, and every name once.
		expect(names()).toEqual(["month-2026-11", "month-2026-11-figure"]);
		expect(document.documentElement.dataset.move).toBe("deeper");
		expect((window.history.state as { move?: string }).move).toBe("deeper");
		expect(requested).not.toContain("/api/months/2026-11");

		let swapped: Promise<void> = Promise.resolve();
		act(() => {
			swapped = updates[0]?.() ?? Promise.resolve();
		});
		// The month's page is in and asking for its data while the transition still runs.
		expect(requested).toContain("/api/months/2026-11");
		expect(screen.getByRole("heading", { level: 1, name: "November 2026" })).toBeTruthy();
		await act(() => swapped);
		const shown = names();
		expect(shown).toEqual(["month-2026-11", "month-2026-11-figure"]);
		expect(new Set(shown).size).toBe(shown.length);
		expect(screen.getByText("327")).toBeTruthy();

		await act(async () => finish());
		expect(document.documentElement.dataset.move).toBeUndefined();
		expect(names()).toEqual([]);
	});
});
