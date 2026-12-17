import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { flushSync } from "react-dom";
import { UNSAFE_createBrowserHistory as createBrowserHistory, Router } from "react-router";
import { hasViewTransitions, prefersReducedMotion, startViewTransition } from "../lib/motion";
import { focusArrival, linkInFocus } from "../lib/page-focus";
import { isMove, type Move, type Place, pageMove } from "../lib/page-move";
import { canReach, restoreScroll, scrollToY } from "../lib/scroll";

type History = ReturnType<typeof createBrowserHistory>;
type Update = Parameters<Parameters<History["listen"]>[0]>[0];
type Shown = Pick<Update, "action" | "location">;

// The two pages of the change under way.
export type Ends = { from: Place; to: Place };

// How long a click waits for the next page's code, and then for its first data, before the page
// changes anyway: longer and the click would feel ignored.
const WAIT = 400;
const POLL = 16;

const InFlight = createContext<Ends | null>(null);
const Holds = createContext<() => () => void>(() => () => undefined);

// A view-transition name, only while a page change runs between two pages that both show this
// element: a name on one page alone would fade on its own instead of moving with its page.
export function useSharedName(name: string, shared: (ends: Ends) => boolean): string | undefined {
	return sharedName(useTransitionEnds(), name, shared);
}

export function sharedName(
	ends: Ends | null,
	name: string,
	shared: (ends: Ends) => boolean,
): string | undefined {
	return ends && shared(ends) ? name : undefined;
}

export function useTransitionEnds(): Ends | null {
	return useContext(InFlight);
}

// A page whose first view needs its data holds the change until the data is in (or the wait is
// over), so the transition animates to the page and not to an empty space. The request is not
// held: the page is already mounted and asking.
export function useHoldTransition(waiting: boolean): void {
	const hold = useContext(Holds);
	useLayoutEffect(() => (waiting ? hold() : undefined), [waiting, hold]);
}

function keptMove(state: unknown): Move | null {
	const move = (state as { move?: unknown } | null)?.move;
	return isMove(move) ? move : null;
}

function until(test: () => boolean, deadline: number): Promise<void> {
	return new Promise((resolve) => {
		const check = () => {
			if (test() || performance.now() >= deadline) resolve();
			else setTimeout(check, POLL);
		};
		check();
	});
}

function headerInView(): boolean {
	const header = document.querySelector("[data-site-header]");
	return header !== null && header.getBoundingClientRect().bottom > 0;
}

type Props = {
	children: ReactNode;
	// Starts loading a page's code; null when it is already loaded or the page has none.
	preload?: (pathname: string) => Promise<unknown> | null;
};

// BrowserRouter, except that a change of page runs inside a view transition with a direction
// (web/DESIGN.md, Motion), kept in history state so back and forward reverse or replay it. A
// change of query alone (a filter in Explore) is not a new page and swaps at once.
export function TransitionRouter({ children, preload }: Props) {
	const history = useRef<History>(null);
	if (history.current === null) history.current = createBrowserHistory({ v5Compat: true });
	const browser = history.current;
	const [state, setState] = useState<Shown>({
		action: browser.action,
		location: browser.location,
	});
	const [ends, setEnds] = useState<Ends | null>(null);
	const shown = useRef(state.location);
	// The newest location. A transition's callback may run after a later navigation has already
	// been applied, so every callback applies this, never the update it was started with.
	const latest = useRef<Shown>(state);
	const entryMove = useRef<Move | null>(keptMove(window.history.state));
	const scrolls = useRef(new Map<string, number>());
	// The link each entry was left by, so back can return focus to it.
	const leftBy = useRef(new Map<string, string>());
	const holds = useRef(0);
	const navigation = useRef(0);
	const load = useRef(preload);
	load.current = preload;

	const hold = useCallback(() => {
		holds.current += 1;
		let held = true;
		return () => {
			if (held) holds.current -= 1;
			held = false;
		};
	}, []);

	useLayoutEffect(() => {
		const restoration = window.history.scrollRestoration;
		window.history.scrollRestoration = "manual";
		let stopRestoring = () => {};

		const unlisten = browser.listen((update) => {
			latest.current = update;
			const from = shown.current;
			const to = update.location;
			shown.current = to;
			if (to.pathname === from.pathname) {
				setState(update);
				return;
			}
			scrolls.current.set(from.key, window.scrollY);
			const link = linkInFocus();
			if (link) leftBy.current.set(from.key, link);
			else leftBy.current.delete(from.key);
			const pop = update.action === "POP";
			const arriving = pop ? keptMove(window.history.state) : null;
			const move = pageMove({
				delta: update.delta,
				from,
				to,
				leaving: entryMove.current,
				arriving,
			});
			if (!pop) window.history.replaceState({ ...window.history.state, move }, "");
			entryMove.current = pop ? arriving : move;
			// Back and forward return to where the visitor was. A new page starts at its top, or at
			// its anchor, which the page scrolls to itself once its entries are in.
			const y = pop ? (scrolls.current.get(to.key) ?? 0) : to.hash ? null : 0;
			const id = ++navigation.current;
			const deadline = performance.now() + WAIT;
			let started = false;
			stopRestoring();
			const root = document.documentElement;
			const current = () => id === navigation.current;
			const arrived = () => {
				if (current()) focusArrival(pop ? (leftBy.current.get(to.key) ?? null) : null, current);
			};

			const plain = () => {
				if (started || !current()) return;
				started = true;
				// A change this one replaced may have left its direction and names behind.
				delete root.dataset.move;
				delete root.dataset.header;
				flushSync(() => {
					setEnds(null);
					setState(latest.current);
				});
				if (y !== null) stopRestoring = restoreScroll(y);
				arrived();
			};

			const animated = () => {
				if (started || !current()) return;
				started = true;
				root.dataset.move = prefersReducedMotion() ? "reduce" : move;
				// The header keeps still only when it is in view on both pages; otherwise it would
				// slide in from where it was, so it moves with its page instead.
				if (headerInView()) root.dataset.header = "still";
				else delete root.dataset.header;
				// The old page names its shared elements before the browser takes its picture.
				flushSync(() => setEnds({ from, to }));
				startViewTransition(async () => {
					flushSync(() => setState(latest.current));
					if (!current()) return;
					if (y === 0) scrollToY(0);
					await until(() => holds.current === 0 && (y === null || canReach(y)), deadline);
					if (!current()) return;
					// One more turn, so the new page's effects (a scroll to its anchor) are in the picture.
					await new Promise((resolve) => setTimeout(resolve));
					if (!current()) return;
					if (y) scrollToY(y);
					if (!headerInView()) delete root.dataset.header;
				}).then(() => {
					if (!current()) return;
					delete root.dataset.move;
					delete root.dataset.header;
					setEnds(null);
					if (y !== null && Math.abs(window.scrollY - y) >= 1) stopRestoring = restoreScroll(y);
					arrived();
				});
			};

			const change = hasViewTransitions() ? animated : plain;
			const loading = load.current?.(to.pathname) ?? null;
			if (!loading) {
				change();
				return;
			}
			// The code is on its way: animate if it comes in time, otherwise change without a transition.
			const late = setTimeout(plain, WAIT);
			loading.then(
				() => {
					clearTimeout(late);
					change();
				},
				() => {
					clearTimeout(late);
					plain();
				},
			);
		});

		return () => {
			unlisten();
			stopRestoring();
			window.history.scrollRestoration = restoration;
		};
	}, [browser]);

	return (
		<Holds.Provider value={hold}>
			<InFlight.Provider value={ends}>
				<Router location={state.location} navigationType={state.action} navigator={browser}>
					{children}
				</Router>
			</InFlight.Provider>
		</Holds.Provider>
	);
}
