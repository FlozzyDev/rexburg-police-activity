import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Ledger } from "./Ledger";
import { made } from "./made-reports";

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

const reports = made("2024-01-01", "2024-01-03", (n) => n + 1);
const WALL = { name: "wall" } as const;

describe("Ledger", () => {
	beforeEach(() => {
		vi.stubGlobal("ResizeObserver", FixedSize);
		vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
	});
	afterEach(() => {
		cleanup();
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it("shows the report under focus and moves by report and by day", () => {
		render(<Ledger reports={reports} layout={WALL} maxHeight={600} />);
		const canvas = screen.getByRole("application");
		expect(canvas.getAttribute("aria-label")).toContain("6 marks, one for each report.");
		act(() => canvas.focus());
		expect(screen.getByText("Report 0 of 2024-01-01.")).toBeTruthy();
		fireEvent.keyDown(canvas, { key: "ArrowRight" });
		expect(screen.getByText("Report 0 of 2024-01-02.")).toBeTruthy();
		fireEvent.keyDown(canvas, { key: "ArrowRight" });
		expect(screen.getByText("Report 1 of 2024-01-02.")).toBeTruthy();
		fireEvent.keyDown(canvas, { key: "PageDown" });
		expect(screen.getByText("Report 0 of 2024-01-03.")).toBeTruthy();
		fireEvent.keyDown(canvas, { key: "PageUp" });
		expect(screen.getByText("Report 0 of 2024-01-02.")).toBeTruthy();
		expect(screen.getByText("2 January 2024")).toBeTruthy();
	});

	it("pins a report with Enter and lets go with Escape", () => {
		const onPick = vi.fn();
		render(<Ledger reports={reports} layout={WALL} maxHeight={600} onPick={onPick} />);
		const canvas = screen.getByRole("application");
		act(() => canvas.focus());
		fireEvent.keyDown(canvas, { key: "End" });
		fireEvent.keyDown(canvas, { key: "Enter" });
		expect(onPick).toHaveBeenLastCalledWith(reports.at(-1));
		fireEvent.keyDown(canvas, { key: "Escape" });
		expect(onPick).toHaveBeenLastCalledWith(null);
	});

	it("does not lay out or move the marks again when only the theme changes", async () => {
		const onPlaced = vi.fn();
		render(<Ledger reports={reports} layout={WALL} onPlaced={onPlaced} maxHeight={600} />);
		const calls = onPlaced.mock.calls.length;
		expect(calls).toBeGreaterThan(0);
		await act(async () => {
			document.documentElement.dataset.theme = "dark";
			await new Promise((r) => setTimeout(r, 0));
		});
		expect(onPlaced.mock.calls.length).toBe(calls);
		delete document.documentElement.dataset.theme;
	});

	it("tells the page how it placed the marks", () => {
		const onPlaced = vi.fn();
		render(<Ledger reports={reports} layout={WALL} maxHeight={600} onPlaced={onPlaced} />);
		expect(onPlaced).toHaveBeenCalled();
		expect(onPlaced.mock.lastCall?.[0].thinned).toBe(1);
	});
});
