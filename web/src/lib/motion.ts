import { type RefObject, useEffect, useRef, useState, useSyncExternalStore } from "react";

const REDUCED = "(prefers-reduced-motion: reduce)";

// A third of an element in view starts its entrance (web/DESIGN.md, Motion).
export const IN_VIEW = 1 / 3;

// The same values as the motion tokens in styles/tokens.css, for the Web Animations API.
export const EASE_ENTER = "cubic-bezier(0.2, 0.8, 0.2, 1)";
export const DURATION = {
	filter: 300,
	rule: 400,
	bar: 450,
	count: 600,
	line: 700,
	stagger: 30,
	staggerLine: 120,
	staggerUnit: 8,
};

export function prefersReducedMotion(): boolean {
	return typeof window !== "undefined" && window.matchMedia?.(REDUCED).matches === true;
}

function subscribe(onChange: () => void): () => void {
	const query = window.matchMedia?.(REDUCED);
	query?.addEventListener("change", onChange);
	return () => query?.removeEventListener("change", onChange);
}

export function usePrefersReducedMotion(): boolean {
	return useSyncExternalStore(subscribe, prefersReducedMotion, () => false);
}

// True from the first time a third of the element is on screen, and never false again. Without
// IntersectionObserver (tests, old browsers) it is true at once, so nothing waits to be seen.
export function useInViewOnce<T extends Element>(): [RefObject<T | null>, boolean] {
	const ref = useRef<T>(null);
	const [seen, setSeen] = useState(false);
	useEffect(() => {
		const element = ref.current;
		if (!element || seen) return;
		if (typeof IntersectionObserver === "undefined") {
			setSeen(true);
			return;
		}
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((e) => e.isIntersecting)) {
					setSeen(true);
					observer.disconnect();
				}
			},
			{ threshold: IN_VIEW },
		);
		observer.observe(element);
		return () => observer.disconnect();
	}, [seen]);
	return [ref, seen];
}

// Runs `play` once, the first time the element is a third in view, unless the reader asked for
// less motion. `play` animates with the Web Animations API; the final state is already in the DOM.
export function useEntrance<T extends Element>(play: (element: T) => void): RefObject<T | null> {
	const [ref, seen] = useInViewOnce<T>();
	const played = useRef(false);
	const latest = useRef(play);
	latest.current = play;
	useEffect(() => {
		const element = ref.current;
		if (!seen || played.current || !element) return;
		played.current = true;
		if (!prefersReducedMotion() && typeof element.animate === "function") latest.current(element);
	}, [seen, ref]);
	return ref;
}

// Each element in turn, `stagger` ms apart.
export function staggered(
	elements: Iterable<Element>,
	keyframes: Keyframe[],
	options: { duration: number; stagger: number },
): void {
	let i = 0;
	for (const element of elements) {
		element.animate(keyframes, {
			duration: options.duration,
			delay: i * options.stagger,
			easing: EASE_ENTER,
			fill: "backwards",
		});
		i += 1;
	}
}

type ViewTransitionDocument = Document & {
	startViewTransition?: (
		update: () => Promise<void>,
	) => { finished?: Promise<unknown> } | undefined;
};

export function hasViewTransitions(): boolean {
	return typeof (document as ViewTransitionDocument).startViewTransition === "function";
}

// Runs `update` inside a view transition: the browser holds a picture of the old page until the
// promise settles, then animates to the new one. Resolves once the animation is over. Call only
// where hasViewTransitions() is true.
export function startViewTransition(update: () => Promise<void>): Promise<void> {
	const transition = (document as ViewTransitionDocument).startViewTransition?.(update);
	const done = () => undefined;
	return (transition?.finished ?? Promise.resolve()).then(done, done);
}
