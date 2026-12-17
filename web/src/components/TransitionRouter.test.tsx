import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Link, type NavigateFunction, Route, Routes, useNavigate } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TransitionRouter, useTransitionEnds } from "./TransitionRouter";

// Stands in for the browser's view transitions, which jsdom does not have.
const doc = document as unknown as { startViewTransition?: (update: () => void) => unknown };

beforeEach(() => {
	vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
});

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
	delete doc.startViewTransition;
	delete document.documentElement.dataset.move;
	delete document.documentElement.dataset.header;
	window.history.replaceState(null, "", "/");
});

let go: NavigateFunction = () => undefined;

function Here({ name }: { name: string }) {
	go = useNavigate();
	const ends = useTransitionEnds();
	return (
		<main id="main">
			<h1>{name}</h1>
			<p>{ends ? "names set" : "no names"}</p>
			<Link to="/a">To page a</Link>
			<Link to="/a?from=2026-01-01">Filter page a</Link>
		</main>
	);
}

function app(preload?: (pathname: string) => Promise<unknown> | null) {
	return (
		<TransitionRouter preload={preload}>
			<header data-site-header="" />
			<Routes>
				<Route index element={<Here name="home" />} />
				<Route path="a" element={<Here name="page a" />} />
				<Route path="b" element={<Here name="page b" />} />
				<Route path="months" element={<Here name="the wall" />} />
				<Route path="months/:month" element={<Here name="a month" />} />
			</Routes>
		</TransitionRouter>
	);
}

// Runs each transition at once and notes the direction it was given.
function recordMoves(): (string | undefined)[] {
	const moves: (string | undefined)[] = [];
	doc.startViewTransition = (update) => {
		moves.push(document.documentElement.dataset.move);
		update();
		return { finished: Promise.resolve() };
	};
	return moves;
}

describe("TransitionRouter", () => {
	it("shows the newest page when an earlier transition finishes last", () => {
		const pending: (() => void)[] = [];
		doc.startViewTransition = (update) => {
			pending.push(update);
			return {};
		};
		render(app());
		act(() => go("/a"));
		act(() => go("/b"));
		expect(pending).toHaveLength(2);
		act(() => {
			pending[1]?.();
		});
		expect(screen.getByText("page b")).toBeTruthy();
		act(() => {
			pending[0]?.();
		});
		expect(screen.getByText("page b")).toBeTruthy();
		expect(screen.queryByText("page a")).toBeNull();
	});

	it("changes the page at once where the browser has no view transitions", () => {
		render(app());
		act(() => go("/a"));
		expect(screen.getByText("page a")).toBeTruthy();
	});

	it("swaps a change of query alone without a transition", () => {
		let started = 0;
		doc.startViewTransition = (update) => {
			started += 1;
			update();
			return {};
		};
		render(app());
		act(() => go("/a"));
		act(() => go("/a?from=2026-01-01"));
		expect(started).toBe(1);
	});

	it("keeps each change's direction in history, reverses it going back and replays it going forward", async () => {
		const moves = recordMoves();
		render(app());
		act(() => go("/months"));
		act(() => go("/months/2026-11"));
		expect(moves).toEqual(["forward", "deeper"]);
		expect((window.history.state as { move?: string }).move).toBe("deeper");
		act(() => go(-1));
		await waitFor(() => expect(moves).toHaveLength(3));
		expect(screen.getByText("the wall")).toBeTruthy();
		act(() => go(1));
		await waitFor(() => expect(moves).toHaveLength(4));
		expect(moves.slice(2)).toEqual(["shallower", "deeper"]);
		expect(screen.getByText("a month")).toBeTruthy();
	});

	it("starts a new page at its top and puts the visitor back where they were on the way back", async () => {
		render(app());
		const scrolled = vi.spyOn(window, "scrollY", "get").mockReturnValue(640);
		act(() => go("/a"));
		expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 0, left: 0, behavior: "instant" });
		scrolled.mockReturnValue(0);
		act(() => go(-1));
		await waitFor(() => expect(screen.getByText("home")).toBeTruthy());
		expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 640, left: 0, behavior: "instant" });
	});

	it("waits for the next page's code before the transition, and goes without one when it is slow", async () => {
		const moves = recordMoves();
		let arrive: () => void = () => undefined;
		const code = new Promise<void>((resolve) => (arrive = resolve));
		render(app((path) => (path === "/a" ? code : path === "/b" ? new Promise(() => {}) : null)));
		act(() => go("/a"));
		expect(moves).toEqual([]);
		expect(screen.getByText("home")).toBeTruthy();
		await act(async () => arrive());
		expect(moves).toHaveLength(1);
		expect(screen.getByText("page a")).toBeTruthy();

		act(() => go("/b"));
		await waitFor(() => expect(screen.getByText("page b")).toBeTruthy(), { timeout: 1000 });
		expect(moves).toHaveLength(1);
	});

	it("lets a newer change win: an older one never scrolls the page it no longer shows", async () => {
		doc.startViewTransition = (update) => ({ finished: Promise.resolve(update()) });
		render(app((path) => (path === "/b" ? new Promise(() => {}) : null)));
		const scrolled = vi.spyOn(window, "scrollY", "get").mockReturnValue(1500);
		act(() => go("/a"));
		scrolled.mockReturnValue(0);
		// Back to a place this page cannot reach yet, so that change waits; then a newer one.
		act(() => go(-1));
		await waitFor(() => expect(screen.getByText("home")).toBeTruthy());
		act(() => go("/b"));
		await waitFor(() => expect(screen.getByText("page b")).toBeTruthy(), { timeout: 1500 });
		await act(() => new Promise((resolve) => setTimeout(resolve, 300)));
		const tops = vi.mocked(window.scrollTo).mock.calls.map((c) => (c[0] as ScrollToOptions).top);
		expect(tops).not.toContain(1500);
		expect(tops.at(-1)).toBe(0);
	});

	it("clears the direction and the names when a newer change goes without a transition", async () => {
		doc.startViewTransition = () => ({ finished: new Promise(() => {}) });
		render(app((path) => (path === "/b" ? new Promise(() => {}) : null)));
		act(() => go("/a"));
		expect(document.documentElement.dataset.move).toBe("forward");
		expect(screen.getByText("names set")).toBeTruthy();
		act(() => go("/b"));
		await waitFor(() => expect(screen.getByText("page b")).toBeTruthy(), { timeout: 1500 });
		expect(document.documentElement.dataset.move).toBeUndefined();
		expect(screen.getByText("no names")).toBeTruthy();
	});

	it("keeps the header still only when it is in view as the change starts", () => {
		const seen: (string | undefined)[] = [];
		doc.startViewTransition = (update) => {
			seen.push(document.documentElement.dataset.header);
			update();
			return { finished: new Promise(() => {}) };
		};
		render(app());
		const header = document.querySelector("[data-site-header]") as HTMLElement;
		const box = vi.spyOn(header, "getBoundingClientRect");
		box.mockReturnValue({ bottom: 80 } as DOMRect);
		act(() => go("/a"));
		box.mockReturnValue({ bottom: -40 } as DOMRect);
		act(() => go("/b"));
		expect(seen).toEqual(["still", undefined]);
	});

	it("moves focus to the new page's title, and back to the link used on the way back", async () => {
		render(app());
		const link = screen.getByRole("link", { name: "To page a" });
		link.focus();
		fireEvent.click(link);
		const title = screen.getByRole("heading", { name: "page a" });
		expect(document.activeElement).toBe(title);
		expect(title.getAttribute("tabindex")).toBe("-1");

		// A change of query alone is the same page: focus stays where it is.
		const filter = screen.getByRole("link", { name: "Filter page a" });
		filter.focus();
		fireEvent.click(filter);
		expect(document.activeElement).toBe(filter);

		act(() => go(-2));
		await waitFor(() => expect(screen.getByText("home")).toBeTruthy());
		await waitFor(() =>
			expect(document.activeElement).toBe(screen.getByRole("link", { name: "To page a" })),
		);
	});
});
