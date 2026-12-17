import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { forgetYears } from "../lib/dataset";
import { address, answer, open, requested, serve } from "./explore-test-kit";

afterEach(() => {
	cleanup();
	forgetYears();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

const OCTOBER = "/explore?from=2026-10-01&to=2026-10-31";

describe("Explore periods", () => {
	it("opens a year's months from its preset, months without reports shown but disabled", async () => {
		serve();
		open("/explore");
		await answer(/^18 reports/);
		fireEvent.click(screen.getByRole("button", { name: "2026" }));
		expect(address()).toBe("?from=2026-01-01&to=2026-12-31");
		const february = await screen.findByRole("button", { name: "February 2026, not published" });
		expect((february as HTMLButtonElement).disabled).toBe(true);
		expect(february.getAttribute("title")).toBe("not published");
		fireEvent.click(screen.getByRole("button", { name: "October 2026" }));
		expect(address()).toBe("?from=2026-10-01&to=2026-10-31");
		expect(await answer(/^12 reports from 1 to 31 October 2026\.$/)).toBeTruthy();
		expect(screen.getByRole("button", { name: "October 2026" }).getAttribute("aria-pressed")).toBe(
			"true",
		);
		expect(screen.getByRole("button", { name: "2026" }).getAttribute("aria-pressed")).toBe("false");
	});

	it("moves an end of the period by keyboard, the figure at once and the address after", async () => {
		serve();
		open(OCTOBER);
		await answer(/^12 reports/);
		const end = screen.getByRole("slider", { name: "End of the period" });
		expect(end.getAttribute("aria-valuetext")).toBe("31 October 2026");
		for (let i = 0; i < 5; i++) fireEvent.keyDown(end, { key: "ArrowLeft" });
		expect(end.getAttribute("aria-valuetext")).toBe("26 October 2026");
		expect(screen.getAllByText("12 reports from 1 to 26 October 2026.")).toHaveLength(1);
		expect((screen.getByLabelText("To") as HTMLInputElement).value).toBe("2026-10-26");
		expect(address()).toBe("?from=2026-10-01&to=2026-10-31");
		await waitFor(() => expect(address()).toBe("?from=2026-10-01&to=2026-10-26"));

		const start = screen.getByRole("slider", { name: "Start of the period" });
		fireEvent.keyDown(start, { key: "PageDown" });
		expect(start.getAttribute("aria-valuetext")).toBe("1 September 2026");
		fireEvent.keyDown(start, { key: "End" });
		expect(start.getAttribute("aria-valuetext")).toBe("26 October 2026");
	});

	it("stops the sentence at the last report when the period runs past it", async () => {
		serve();
		open("/explore?from=2026-01-01&to=2026-12-31");
		expect(await answer(/^18 reports from 1 January to 15 December 2026\.$/)).toBeTruthy();
	});

	it("makes one drag one step back in the history", async () => {
		serve();
		open("/explore");
		await answer(/^18 reports/);
		fireEvent.click(screen.getByRole("button", { name: "2026" }));
		expect(address()).toBe("?from=2026-01-01&to=2026-12-31");
		const end = screen.getByRole("slider", { name: "End of the period" });
		fireEvent.focus(end);
		fireEvent.keyDown(end, { key: "PageDown" });
		await waitFor(() => expect(address()).toBe("?from=2026-01-01&to=2026-11-15"));
		fireEvent.keyDown(end, { key: "PageDown" });
		await waitFor(() => expect(address()).toBe("?from=2026-01-01&to=2026-10-15"));
		fireEvent.click(screen.getByRole("button", { name: "Back" }));
		expect(address()).toBe("?from=2026-01-01&to=2026-12-31");
		fireEvent.click(screen.getByRole("button", { name: "Back" }));
		expect(address()).toBe("");
		fireEvent.click(screen.getByRole("button", { name: "Forward" }));
		fireEvent.click(screen.getByRole("button", { name: "Forward" }));
		expect(address()).toBe("?from=2026-01-01&to=2026-10-15");
	});

	it("writes a pointer drag to the address once, when it lets go", async () => {
		serve();
		open(OCTOBER);
		await answer(/^12 reports/);
		const plot = screen.getByRole("slider", { name: "End of the period" })
			.parentElement as HTMLElement;
		// 640 px across 1,080 days: x 620 is 12 November 2026, x 635 is 7 December, both outside
		// October's selection, so the press starts a new one.
		fireEvent.pointerDown(plot, { button: 0, clientX: 620, pointerId: 1 });
		fireEvent.pointerMove(plot, { clientX: 635, pointerId: 1 });
		expect(await answer(/^1 report from 12 November to 7 December 2026\.$/)).toBeTruthy();
		await new Promise((resolve) => setTimeout(resolve, 400));
		expect(address()).toBe("?from=2026-10-01&to=2026-10-31");
		fireEvent.pointerUp(plot, { clientX: 635, pointerId: 1 });
		expect(address()).toBe("?from=2026-11-12&to=2026-12-07");
		fireEvent.click(screen.getByRole("button", { name: "Back" }));
		expect(address()).toBe("?from=2026-10-01&to=2026-10-31");
	});

	it("compares with the nearest year that has reports, and says why a year is not offered", async () => {
		const { fetch } = serve();
		open(OCTOBER);
		await answer(/^12 reports/);
		fireEvent.click(screen.getByRole("button", { name: "Compare with another period" }));
		expect(address()).toBe("?from=2026-10-01&to=2026-10-31&cfrom=2024-10-01&cto=2024-10-31");
		expect(
			await screen.findByText(
				"12 reports in October 2026 against 0 in October 2024: 12 more in October 2026.",
			),
		).toBeTruthy();
		const year = screen.getByRole("button", { name: /^A year earlier/ }) as HTMLButtonElement;
		expect(year.disabled).toBe(true);
		expect(screen.getByText("A year earlier: No reports were published for 2025.")).toBeTruthy();
		expect(
			screen.getByRole("button", { name: /^Two years earlier/ }).getAttribute("aria-pressed"),
		).toBe("true");
		// October 2024 has no reports in the months the site lists, so no year is asked for it.
		expect(requested(fetch)).toEqual(["/api/meta", "/api/data/2026"]);
	});

	it("opens a shared comparison from its address and keeps it through other filters", async () => {
		serve();
		open(`${OCTOBER}&cfrom=2026-01-01&cto=2026-01-31`);
		expect(
			await screen.findByText(
				"12 reports in October 2026 against 5 in January 2026: 7 more in October 2026.",
			),
		).toBeTruthy();
		expect(screen.getAllByRole("button", { name: "as CSV" })).toHaveLength(2);
		fireEvent.click(screen.getByRole("button", { name: "Traffic" }));
		expect(address()).toBe(
			"?from=2026-10-01&to=2026-10-31&group=traffic&cfrom=2026-01-01&cto=2026-01-31",
		);
		expect(
			await screen.findByText(
				"0 reports in October 2026 against 2 in January 2026: 2 fewer in October 2026.",
			),
		).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Stop comparing" }));
		expect(address()).toBe("?from=2026-10-01&to=2026-10-31&group=traffic");
	});

	it("compares periods of different lengths per day", async () => {
		serve();
		open(`${OCTOBER}&cfrom=2026-01-01&cto=2026-01-10`);
		expect(
			await screen.findByText(
				"0.4 a day in October 2026 against 0.5 a day from 1 to 10 January 2026: fewer a day in October 2026. 12 reports in 31 days against 5 in 10 days. The periods differ in length, so they are compared per day.",
			),
		).toBeTruthy();
	});

	it("says which parts of an address it could not read", async () => {
		serve();
		open("/explore?from=2026-13-45&page=abc&cfrom=2026-01-01");
		const notice = await screen.findByText(
			"Part of this address could not be read and was left out.",
		);
		expect(notice.parentElement?.textContent).toContain("Not read: from, page, cfrom and cto.");
		expect(await answer(/^18 reports/)).toBeTruthy();
	});

	it("shows what one chosen classification usually means beside the answer", async () => {
		const { fetch } = serve();
		open("/explore?classification=TRAFFIC%20ACCIDENT");
		expect(await answer(/^2 reports/)).toBeTruthy();
		const panel = screen.getByText("What this usually means").parentElement as HTMLElement;
		expect(await within(panel).findByText("412 reports")).toBeTruthy();
		await waitFor(() => expect(requested(fetch)).toContain("/api/data/2024"));
	});
});
