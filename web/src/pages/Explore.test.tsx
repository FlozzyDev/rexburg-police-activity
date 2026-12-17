import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { forgetYears } from "../lib/dataset";
import {
	address,
	answer,
	BICYCLES,
	open,
	requested,
	rows,
	serve,
	tableRows,
	yearOf,
} from "./explore-test-kit";

afterEach(() => {
	cleanup();
	forgetYears();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe("Explore", () => {
	it("filters the year's reports in the browser for the view in the address", async () => {
		const { fetch } = serve();
		open("/explore?q=bicycle&group=property&from=2026-01-01");
		expect(
			await screen.findByText(
				"12 reports from 1 January to 15 December 2026 in Property matching “bicycle”.",
			),
		).toBeTruthy();
		expect(requested(fetch)).toEqual(["/api/meta", "/api/data/2026"]);
		expect(screen.getByRole("button", { name: "Property" }).getAttribute("aria-pressed")).toBe(
			"true",
		);
		expect((screen.getByLabelText("Words in the synopsis") as HTMLInputElement).value).toBe(
			"bicycle",
		);
		await screen.findByRole("table");
		expect(tableRows()).toHaveLength(12);
	});

	it("means the latest twelve months when the address has no dates", async () => {
		const { fetch } = serve();
		open("/explore");
		expect(
			await screen.findByText("18 reports from 16 December 2025 to 15 December 2026."),
		).toBeTruthy();
		expect(requested(fetch)).toEqual(["/api/meta", "/api/data/2026"]);
		expect(
			screen.getByRole("button", { name: /^Last 12 months/ }).getAttribute("aria-pressed"),
		).toBe("true");
		expect((screen.getByLabelText("From") as HTMLInputElement).value).toBe("2025-12-16");
	});

	it("loads the other years for All, saying which, with the last results dimmed meanwhile", async () => {
		const { fetch, release } = serve({ hold: "2024" });
		open("/explore");
		await answer(/^18 reports/);
		fireEvent.click(screen.getByRole("button", { name: /^All/ }));
		expect(address()).toBe("?from=2024-01-01");
		expect(await screen.findByText("Loading the reports for 2024…")).toBeTruthy();
		expect(screen.getByRole("table").closest("[aria-busy]")?.getAttribute("aria-busy")).toBe(
			"true",
		);
		expect(screen.getByText("18 reports from 16 December 2025 to 15 December 2026.")).toBeTruthy();
		await release();
		expect(
			await screen.findByText("21 reports from 1 January 2024 to 15 December 2026."),
		).toBeTruthy();
		expect(screen.queryByText(/^Loading/)).toBeNull();
		expect(requested(fetch)).toEqual(["/api/meta", "/api/data/2026", "/api/data/2024"]);
	});

	it("says which year failed and asks again on Try again", async () => {
		const { fetch } = serve({ fail: "2024" });
		open("/explore?from=2024-01-01");
		const alert = await screen.findByRole("alert");
		expect(alert.textContent).toContain(
			"The reports for 2024 could not be loaded. The database is not answering.",
		);
		expect(screen.queryByRole("table")).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "Try again" }));
		await waitFor(() =>
			expect(requested(fetch).filter((p) => p === "/api/data/2024")).toHaveLength(2),
		);
		expect(requested(fetch).filter((p) => p === "/api/data/2026")).toHaveLength(1);
	});

	it("puts a chosen group in the address and asks for nothing more", async () => {
		const { fetch } = serve();
		open("/explore?page=2");
		await answer(/^18 reports/);
		fireEvent.click(screen.getByRole("button", { name: "Traffic" }));
		expect(address()).toBe("?group=traffic");
		expect(await answer(/^2 reports .* in Traffic\.$/)).toBeTruthy();
		expect(requested(fetch)).toEqual(["/api/meta", "/api/data/2026"]);
	});

	it("searches after a pause and keeps a click made during it", async () => {
		const { fetch } = serve();
		open("/explore");
		await answer(/^18 reports/);
		const box = screen.getByLabelText("Words in the synopsis");
		fireEvent.change(box, { target: { value: "wallet" } });
		fireEvent.click(screen.getByRole("button", { name: "Property" }));
		expect(address()).toBe("?group=property");
		await waitFor(() => expect(address()).toBe("?group=property&q=wallet"));
		expect(await answer(/^3 reports .* matching “wallet”\.$/)).toBeTruthy();
		expect(requested(fetch)).toHaveLength(2);
	});

	it("searches at once on Enter", async () => {
		serve();
		open("/explore");
		await answer(/^18 reports/);
		const box = screen.getByLabelText("Words in the synopsis");
		fireEvent.change(box, { target: { value: "dog" } });
		fireEvent.submit(box.closest("form") as HTMLFormElement);
		expect(address()).toBe("?q=dog");
	});

	it("pages with real links that keep the filters, and orders oldest first", async () => {
		const many = rows(60, { date: "2026-12-02" });
		serve({ years: { "2026": yearOf("2026", many) } });
		open("/explore?group=property");
		await screen.findByText(
			"Reports 1 to 25 of 60, newest first. Each synopsis is shown as the department published it.",
		);
		expect(tableRows()[0]?.textContent).toContain(many[59]?.synopsis);
		const pages = screen.getByRole("navigation", { name: "Pages of reports" });
		const next = within(pages).getByRole("link", { name: "Next" });
		expect(next.getAttribute("href")).toBe("/explore?group=property&page=2");
		expect(within(pages).getByRole("link", { name: "Page 3" }).getAttribute("href")).toBe(
			"/explore?group=property&page=3",
		);
		fireEvent.click(next);
		await answer(/^Reports 26 to 50 of 60/);
		expect(tableRows()[0]?.textContent).toContain(many[34]?.synopsis);

		fireEvent.change(screen.getByLabelText("Order"), { target: { value: "oldest" } });
		await waitFor(() => expect(address()).toBe("?group=property&sort=oldest"));
		expect(tableRows()[0]?.textContent).toContain(many[0]?.synopsis);
	});

	it("builds the downloads in the browser from the reports that match", async () => {
		serve();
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
		open("/explore?q=bicycle&group=property&from=2026-01-01");
		await answer(/^12 reports/);
		fireEvent.click(screen.getByRole("button", { name: "as CSV" }));
		fireEvent.click(screen.getByRole("button", { name: "as JSON" }));
		expect(names).toEqual([
			"rexburg-police-activity-2026-01-01-all.csv",
			"rexburg-police-activity-2026-01-01-all.json",
		]);
		const csv = (await made[0]?.text())?.trimEnd().split("\r\n") ?? [];
		expect(csv).toHaveLength(13);
		expect(csv[1]).toBe(
			`2026-10-26,FOUND PROPERTY,property,${BICYCLES[0]?.synopsis},${BICYCLES[0]?.id}`,
		);
		const json = JSON.parse((await made[1]?.text()) ?? "");
		expect(json.total).toBe(12);
		expect(json.records[11]).toEqual(BICYCLES[11]);
	});

	it("says plainly when nothing matches and offers to clear the filters", async () => {
		serve();
		open("/explore?q=zebra");
		expect(await screen.findByText("No reports match these filters.")).toBeTruthy();
		expect(screen.queryByRole("table")).toBeNull();
		expect(screen.queryByRole("button", { name: "as CSV" })).toBeNull();
		const clears = screen.getAllByRole("button", { name: "Clear filters" });
		fireEvent.click(clears[clears.length - 1] as HTMLElement);
		await waitFor(() => expect(address()).toBe(""));
		expect((screen.getByLabelText("Words in the synopsis") as HTMLInputElement).value).toBe("");
	});

	it("drops words typed but not yet searched when the filters are cleared", async () => {
		serve();
		open("/explore?group=traffic");
		await answer(/^2 reports/);
		fireEvent.change(screen.getByLabelText("Words in the synopsis"), { target: { value: "bic" } });
		fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
		expect(address()).toBe("");
		await new Promise((resolve) => setTimeout(resolve, 400));
		expect(address()).toBe("");
		expect((screen.getByLabelText("Words in the synopsis") as HTMLInputElement).value).toBe("");
	});

	it("shows the reports as one table, laid out for a phone by the stylesheet alone", async () => {
		serve();
		open("/explore?classification=WELFARE%20CHECK");
		await answer(/^1 report /);
		await screen.findByRole("table");
		expect(tableRows()).toHaveLength(1);
		expect(tableRows()[0]?.textContent).toMatch(
			/^1 December 2026WELFARE CHECK, Welfare and healthOfficers took a report of a found bicycle \(\d+\)\.$/,
		);
		expect(screen.queryByRole("list", { name: "Reports" })).toBeNull();
	});

	it("explains a start date after the end date and loads nothing", async () => {
		const { fetch } = serve();
		open("/explore?from=2026-06-01&to=2026-01-01");
		const alert = await screen.findByRole("alert");
		expect(alert.textContent).toContain(
			"The start date, 1 June 2026, is after the end date, 1 January 2026.",
		);
		expect(screen.queryByRole("table")).toBeNull();
		expect(requested(fetch)).toEqual(["/api/meta"]);
	});
});
