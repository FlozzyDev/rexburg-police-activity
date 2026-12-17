import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { forgetYears } from "../lib/dataset";
import { Data } from "./Data";
import { META, STATUS, serve } from "./data-pages-kit";

afterEach(() => {
	cleanup();
	forgetYears();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

const show = () =>
	render(
		<MemoryRouter>
			<Data />
		</MemoryRouter>,
	);

const report = (id: string, date: string) => ({
	id,
	date,
	classification: "THEFT",
	group: "property",
	synopsis: "A bicycle was taken.",
});

const year = (y: string, id: string) => ({
	year: y,
	months: [{ month: `${y}-03`, reports: [report(id, `${y}-03-02`)] }],
});

const SMALL_META = {
	...META,
	total: 2,
	months: [
		{ month: "2024-03", count: 1 },
		{ month: "2026-03", count: 1 },
	],
};

const ROUTES = {
	"/api/meta": SMALL_META,
	"/api/status": STATUS,
	"/api/data/2024": year("2024", "a"),
	"/api/data/2026": year("2026", "b"),
};

const line = (title: string) =>
	within(screen.getByRole("list", { name: "Files to download" }))
		.getByText(title, { selector: "span" })
		.closest("li") as HTMLElement;

describe("Data", () => {
	it("lists each file with its count and downloads no year until a file is asked for", async () => {
		const fetch = serve(ROUTES);
		show();
		const ledger = await screen.findByRole("list", { name: "Files to download" });
		expect(
			within(ledger)
				.getAllByRole("listitem")
				.map((li) => li.firstElementChild?.textContent),
		).toEqual(["Every report", "2024", "2026"]);
		expect(within(line("Every report")).getByText("2 records")).toBeTruthy();
		expect(within(line("2024")).getAllByText("size shown once made")).toHaveLength(2);
		await waitFor(() => expect(fetch.mock.calls.some(([p]) => p === "/api/status")).toBe(true));
		expect(fetch.mock.calls.filter(([p]) => String(p).startsWith("/api/data/"))).toEqual([]);
	});

	it("makes one file of every year, then shows the sizes of the files it made", async () => {
		serve(ROUTES);
		const made: Blob[] = [];
		vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
			made.push(blob as Blob);
			return "blob:test";
		});
		vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
		const names: string[] = [];
		vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
			this: HTMLAnchorElement,
		) {
			names.push(this.download);
		});
		show();
		const csv =
			"date,classification,group,synopsis,id\r\n2024-03-02,THEFT,property,A bicycle was taken.,a\r\n2026-03-02,THEFT,property,A bicycle was taken.,b\r\n";
		fireEvent.click(await screen.findByRole("button", { name: "Every report as CSV" }));
		await waitFor(() => expect(names).toEqual(["rexburg-police-activity-all-all.csv"]));
		expect(await made[0]?.text()).toBe(csv);
		await waitFor(() =>
			expect(within(line("Every report")).getByText(`${csv.length} bytes`)).toBeTruthy(),
		);
		expect(within(line("2024")).queryByText("size shown once made")).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "2024 as JSON" }));
		await waitFor(() =>
			expect(names.at(-1)).toBe("rexburg-police-activity-2024-01-01-2024-12-31.json"),
		);
		expect(JSON.parse((await made[1]?.text()) ?? "").total).toBe(1);
	});

	it("lists the routes and fetches an example only when asked", async () => {
		const fetch = serve(ROUTES);
		show();
		const routes = screen.getByRole("list", { name: "API routes" });
		expect(
			within(routes)
				.getAllByRole("listitem")
				.map((li) => li.querySelector("p")?.textContent?.replace("kept 5 min", "").trim()),
		).toEqual([
			"GET /api/data/:year",
			"GET /api/meta",
			"GET /api/overview",
			"GET /api/months/:month",
			"GET /api/status",
			"GET /api/health",
		]);
		const status = within(routes).getAllByRole("listitem")[4] as HTMLElement;
		const asked = () => fetch.mock.calls.filter(([p]) => p === "/api/status").length;
		await waitFor(() => expect(asked()).toBe(1));
		const year = within(routes).getAllByRole("listitem")[0] as HTMLElement;
		expect(within(year).getByRole("button").textContent).toBe(
			"Show example (downloads all 1 reports of 2026)",
		);
		fireEvent.click(within(status).getByRole("button", { name: "Show example" }));
		expect(await within(status).findByText(/^Status 200 · .* of JSON/)).toBeTruthy();
		expect(asked()).toBe(2);
		expect(within(status).getByText(/"lastCheck": "2026-12-14T14:00:02.000Z"/)).toBeTruthy();
		const month = within(routes).getAllByRole("listitem")[3] as HTMLElement;
		expect(within(month).getByRole("link").getAttribute("href")).toBe("/api/months/2026-03");
	});

	it("draws each file by the dates of its reports, with the unpublished year and the overlaps", async () => {
		serve({ ...ROUTES, "/api/meta": META });
		const { container } = show();
		const file = await screen.findByRole("link", { name: "2024 Daily Activity Report" });
		expect(file.getAttribute("href")).toBe("https://5il.co/3jh7b");
		const rows = [...container.querySelectorAll("figure ol > li")].map((li) => li.textContent);
		expect(rows).toEqual([
			"2024 Daily Activity Reportreports dated 1 January to 31 December 2024 · 5,026 rows",
			"2026 January Daily Activity Reportreports dated 1 to 31 January 2026 · 362 rows, 5 marked by the department as duplicates or to be deleted, and set aside",
			"2025 Daily Activity Reportreports dated 1 January to 16 March 2026 · 827 rowsfile asks for 1 January to 31 December 2026",
		]);
		// Bands are drawn in each track, never behind the labels.
		const tracks = [...container.querySelectorAll("figure ol > li > div")];
		expect(tracks.map((t) => t.querySelectorAll("[data-unpublished]").length)).toEqual([1, 1, 1]);
		expect(tracks.map((t) => t.querySelectorAll("[data-overlap]").length)).toEqual([1, 1, 1]);
		expect(container.querySelectorAll("figure ol > li > p [data-unpublished]")).toHaveLength(0);
		expect(screen.getByText(/The hatched band is 1 January to 31 December 2025/)).toBeTruthy();
		expect(
			screen.getByText(/across the reports from 1 January 2024 to 15 December 2026/),
		).toBeTruthy();
		expect(
			screen.getByText(/More than one file holds reports dated 1 to 31 January 2026 \(two files\)/),
		).toBeTruthy();
		const undated = [...container.querySelectorAll("figure ul > li")].map((li) => li.textContent);
		expect(undated).toEqual([
			"2026 November Daily Activity Report: dates of its reports not known, file asks for 1 to 30 November 2026, 327 rows, refused: nothing from it is stored",
		]);
		expect(
			screen.getByText("The site last checked the department's page on 14 December 2026."),
		).toBeTruthy();
	});

	it("still lists every file when none has dates and meta failed", async () => {
		const files = STATUS.files.map((f) => ({ ...f, firstDate: null, lastDate: null }));
		serve({ ...ROUTES, "/api/status": { ...STATUS, files } }, { failing: ["/api/meta"] });
		const { container } = show();
		expect(await screen.findByRole("link", { name: "2024 Daily Activity Report" })).toBeTruthy();
		expect(container.querySelectorAll("[data-bar]")).toHaveLength(0);
		expect([...container.querySelectorAll("figure ul > li")].map((li) => li.textContent)).toEqual([
			"2024 Daily Activity Report: dates of its reports not known, file asks for 1 January to 31 December 2024, 5,026 rows",
			"2025 Daily Activity Report: dates of its reports not known, file asks for 1 January to 31 December 2026, 827 rows",
			"2026 January Daily Activity Report: dates of its reports not known, file asks for 1 to 31 January 2026, 362 rows, 5 marked by the department as duplicates or to be deleted, and set aside",
			"2026 November Daily Activity Report: dates of its reports not known, file asks for 1 to 30 November 2026, 327 rows, refused: nothing from it is stored",
		]);
	});

	it("keeps its text when meta and status fail", async () => {
		serve(ROUTES, { failing: ["/api/meta", "/api/status"] });
		show();
		expect(await screen.findByText("The record count could not be loaded.")).toBeTruthy();
		expect(await screen.findByText("The list of files could not be loaded.")).toBeTruthy();
		expect(screen.getByRole("heading", { level: 2, name: "The API" })).toBeTruthy();
		expect(screen.getByText(/About 120 requests a minute/)).toBeTruthy();
	});
});
