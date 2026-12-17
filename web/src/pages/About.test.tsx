import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { About } from "./About";
import { META, serve } from "./data-pages-kit";

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

const show = () =>
	render(
		<MemoryRouter>
			<About />
		</MemoryRouter>,
	);

const HEADINGS = [
	"What this site is",
	"Where the reports come from",
	"From PDF to page",
	"What a report is and is not",
	"The unpublished year",
	"The seven groups",
	"How the summaries were written",
	"Corrections and contact",
	"Not an official site",
];

describe("About", () => {
	it("indexes its sections in order, one heading each under the page's title", () => {
		serve({ "/api/meta": META });
		show();
		const index = screen.getByRole("navigation", { name: "On this page" });
		expect(
			within(index)
				.getAllByRole("link")
				.map((a) => [a.textContent, a.getAttribute("href")]),
		).toEqual(
			HEADINGS.map((h, i) => [
				h,
				`#${["what", "source", "path", "report", "unpublished", "groups", "summaries", "corrections", "official"][i]}`,
			]),
		);
		expect(screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent)).toEqual([
			"About this site",
		]);
		expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(
			HEADINGS,
		);
		expect(
			within(index)
				.getAllByRole("link")
				.filter((a) => a.hasAttribute("aria-current")),
		).toHaveLength(1);
	});

	it("draws the path from PDF to page as six steps", () => {
		serve({ "/api/meta": META });
		show();
		const steps = screen
			.getAllByRole("listitem")
			.filter((li) => li.closest("ol") && !li.closest("nav"));
		expect(steps.map((s) => s.querySelector("p")?.textContent)).toEqual([
			"01 PDF",
			"02 Text",
			"03 Rows",
			"04 Checked",
			"05 Stored",
			"06 Summarized",
		]);
	});

	it("pulls its figures from meta and sizes the classification chips by count", async () => {
		serve({ "/api/meta": META });
		show();
		expect(await screen.findByText("9,032")).toBeTruthy();
		expect(screen.getByText("2024–26")).toBeTruthy();
		expect(screen.getByText("1 January 2024 to 15 December 2026")).toBeTruthy();
		expect(screen.getByText("4")).toBeTruthy();

		const service = screen.getByRole("list", { name: "Classifications in Service and assistance" });
		const chips = within(service).getAllByRole("link");
		expect(chips.map((c) => [c.textContent, c.getAttribute("href")])).toEqual([
			["PUBLIC SERVICE900", "/guide#public-service"],
			["AGENCY ASSIST500", "/guide#agency-assist"],
			["FOUND PROPERTY3", "/guide#found-property"],
		]);
		const steps = chips.map((c) => c.className.split(" ").at(-1));
		expect(new Set(steps).size).toBe(2);
		expect(steps[0]).toBe(steps[1]);
		expect(steps[2]).not.toBe(steps[0]);
		// The seven groups always show, in their fixed order.
		expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
			"Service and assistance",
			"Traffic",
			"Property",
			"Disturbances and disputes",
			"Welfare and health",
			"Offenses against people",
			"Other",
		]);
		expect(screen.getByRole("link", { name: "halebitdev@gmail.com" }).getAttribute("href")).toBe(
			"mailto:halebitdev@gmail.com",
		);
		expect(
			screen.getByText(/This site sets those rows aside \(35 so far\) and counts every other row/),
		).toBeTruthy();
	});

	it("keeps its text readable while meta loads", () => {
		serve({}, { pending: ["/api/meta"] });
		show();
		expect(screen.getByText(/One row is one report, not one crime/)).toBeTruthy();
		expect(screen.queryByText("9,032")).toBeNull();
		expect(screen.queryAllByRole("heading", { level: 3 })).toEqual([]);
	});

	it("keeps its text and says the groups failed when meta fails", async () => {
		serve({}, { failing: ["/api/meta"] });
		show();
		expect(await screen.findByText("The groups could not be loaded.")).toBeTruthy();
		expect(
			screen.getByRole("heading", { level: 2, name: "What a report is and is not" }),
		).toBeTruthy();
		expect(screen.getByText(/The 2025 reports have not been published/)).toBeTruthy();
	});
});
