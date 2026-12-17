import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { layout } from "../ledger/layouts";
import { made } from "../ledger/made-reports";
import { CAPTION, FALLBACK, RaiseStage, type SceneModule } from "./RaiseStage";
import type { SceneOptions } from "./scene";

function sized(width: number) {
	return class {
		constructor(private readonly callback: ResizeObserverCallback) {}
		observe() {
			this.callback(
				[{ contentRect: { width, height: 600 } } as ResizeObserverEntry],
				this as unknown as ResizeObserver,
			);
		}
		disconnect() {}
		unobserve() {}
	};
}
const FixedSize = sized(1000);

const reports = made("2024-01-01", "2024-02-29", (n) => 1 + (n % 4));
const placed = layout(
	reports,
	{ width: 1000, height: 600 },
	{ name: "wall" },
	{
		lineHeight: 18,
		charWidth: 7.2,
	},
);

// Stands in for the Three.js scene: a canvas in the host, and a count of what was made and freed.
function fakeScene(fail = false) {
	const made = { created: 0, disposed: 0, options: null as SceneOptions | null };
	const module: SceneModule = {
		createScene(options) {
			if (fail) throw new Error("Error creating WebGL context.");
			made.created++;
			made.options = options;
			const canvas = document.createElement("canvas");
			canvas.tabIndex = 0;
			options.host.append(canvas);
			return {
				raise: () => Promise.resolve(),
				flatten: () => Promise.resolve(),
				reset: () => {},
				setPalette: () => {},
				resize: () => {},
				dispose: () => {
					made.disposed++;
					canvas.remove();
				},
			};
		},
	};
	return { made, load: vi.fn(() => Promise.resolve(module)) };
}

function stage(load: () => Promise<SceneModule>, calendar = true) {
	return (
		<RaiseStage reports={reports} placed={placed} calendar={calendar} load={load}>
			<canvas data-testid="flat" />
		</RaiseStage>
	);
}

const raiseButton = () => screen.getByRole("button", { name: "Raise" });

describe("RaiseStage", () => {
	beforeEach(() => {
		vi.stubGlobal("ResizeObserver", FixedSize);
		vi.stubGlobal("WebGLRenderingContext", class {});
		vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
	});
	afterEach(() => {
		cleanup();
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it("loads the scene only when Raise is pressed, and says what the raised view shows", async () => {
		const { made, load } = fakeScene();
		render(stage(load));
		expect(load).not.toHaveBeenCalled();
		expect(raiseButton().getAttribute("aria-pressed")).toBe("false");
		fireEvent.click(raiseButton());
		await waitFor(() => expect(screen.getByRole("button", { name: "Flatten" })).toBeTruthy());
		expect(load).toHaveBeenCalledTimes(1);
		expect(raiseButton().getAttribute("aria-pressed")).toBe("true");
		expect(screen.getByText(CAPTION)).toBeTruthy();
		expect(screen.getByRole("button", { name: "Reset view" })).toBeTruthy();
		expect(made.options?.label).toContain("set out as a calendar");
		expect(made.options?.label).toContain(`${placed.marks} marks, one for each report.`);
		expect(made.options?.reports).toBe(reports);
		expect(made.options?.placed).toBe(placed);
	});

	it("raises and flattens ten times leaving one canvas and every scene freed", async () => {
		const { made, load } = fakeScene();
		const { container } = render(stage(load));
		for (let k = 0; k < 10; k++) {
			fireEvent.click(raiseButton());
			await waitFor(() => expect(screen.queryByRole("button", { name: "Flatten" })).toBeTruthy());
			expect(container.querySelectorAll("canvas")).toHaveLength(2);
			fireEvent.click(screen.getByRole("button", { name: "Flatten" }));
			await waitFor(() => expect(raiseButton().getAttribute("aria-pressed")).toBe("false"));
		}
		expect(made.created).toBe(10);
		expect(made.disposed).toBe(10);
		expect(container.querySelectorAll("canvas")).toHaveLength(1);
	}, 20_000);

	it("frees the scene when the page goes, and when the wall stops being the calendar", async () => {
		const { made, load } = fakeScene();
		const view = render(stage(load));
		fireEvent.click(raiseButton());
		await waitFor(() => expect(made.created).toBe(1));
		view.rerender(stage(load, false));
		await waitFor(() => expect(made.disposed).toBe(1));
		expect(raiseButton().getAttribute("aria-pressed")).toBe("false");
		view.rerender(stage(load, true));
		fireEvent.click(raiseButton());
		await waitFor(() => expect(made.created).toBe(2));
		view.unmount();
		expect(made.disposed).toBe(2);
	});

	it("keeps focus on Raise, and brings it back there when the view lays itself down", async () => {
		const { made, load } = fakeScene();
		const view = render(stage(load));
		act(() => raiseButton().focus());
		fireEvent.click(raiseButton());
		await waitFor(() => expect(screen.queryByRole("button", { name: "Flatten" })).toBeTruthy());
		expect(document.activeElement).toBe(raiseButton());
		const flatten = screen.getByRole("button", { name: "Flatten" });
		act(() => flatten.focus());
		fireEvent.click(flatten);
		await waitFor(() => expect(raiseButton().getAttribute("aria-pressed")).toBe("false"));
		expect(document.activeElement).toBe(raiseButton());
		fireEvent.click(raiseButton());
		await waitFor(() => expect(made.created).toBe(2));
		await waitFor(() => expect(screen.queryByRole("button", { name: "Flatten" })).toBeTruthy());
		const raised = view.container.querySelectorAll("canvas")[1] as HTMLCanvasElement;
		act(() => raised.focus());
		expect(document.activeElement).toBe(raised);
		act(() => made.options?.onLost());
		await waitFor(() => expect(document.activeElement).toBe(raiseButton()));
	});

	it("stays flat with a plain notice when WebGL cannot start", async () => {
		const { load } = fakeScene(true);
		render(stage(load));
		fireEvent.click(raiseButton());
		await waitFor(() => expect(screen.getByText(FALLBACK)).toBeTruthy());
		expect(raiseButton().getAttribute("aria-pressed")).toBe("false");
		expect(screen.getByTestId("flat").closest("[inert]")).toBeNull();
	});

	it("returns to the flat wall when the context is lost", async () => {
		const { made, load } = fakeScene();
		render(stage(load));
		fireEvent.click(raiseButton());
		await waitFor(() => expect(screen.queryByRole("button", { name: "Flatten" })).toBeTruthy());
		act(() => made.options?.onLost());
		expect(made.disposed).toBe(1);
		expect(screen.getByText(FALLBACK)).toBeTruthy();
	});

	it("is not offered under reduced motion, without WebGL or when narrow", () => {
		const { load } = fakeScene();
		vi.stubGlobal("matchMedia", (q: string) => ({
			matches: q.includes("reduce"),
			addEventListener() {},
			removeEventListener() {},
		}));
		render(stage(load));
		expect(screen.queryByRole("button", { name: "Raise" })).toBeNull();
		cleanup();
		vi.unstubAllGlobals();
		vi.stubGlobal("ResizeObserver", FixedSize);
		render(stage(load));
		expect(screen.queryByRole("button", { name: "Raise" })).toBeNull();
		cleanup();
		vi.stubGlobal("WebGLRenderingContext", class {});
		vi.stubGlobal("ResizeObserver", sized(599));
		render(stage(load));
		expect(screen.queryByRole("button", { name: "Raise" })).toBeNull();
		cleanup();
		vi.stubGlobal("ResizeObserver", sized(600));
		render(stage(load));
		expect(screen.getByRole("button", { name: "Raise" })).toBeTruthy();
	});
});
