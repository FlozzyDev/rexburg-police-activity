import { type RefObject, useEffect, useRef, useState } from "react";
import type { Box } from "./layouts";
import { type Palette, readPalette } from "./paint";

export function usePalette(probe: RefObject<HTMLElement | null>): Palette | null {
	const [palette, setPalette] = useState<Palette | null>(null);
	useEffect(() => {
		const element = probe.current;
		if (!element) return;
		const update = () => setPalette(readPalette(element));
		update();
		const themes = new MutationObserver(update);
		themes.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
		const scheme = window.matchMedia?.("(prefers-color-scheme: dark)");
		scheme?.addEventListener("change", update);
		document.fonts?.ready.then(update, () => {});
		return () => {
			themes.disconnect();
			scheme?.removeEventListener("change", update);
		};
	}, [probe]);
	return palette;
}

export function useBox(element: RefObject<HTMLElement | null>): Box {
	const [box, setBox] = useState<Box>({ width: 0, height: 0 });
	useEffect(() => {
		const el = element.current;
		if (!el || typeof ResizeObserver === "undefined") return;
		const observer = new ResizeObserver(([entry]) => {
			if (!entry) return;
			const { width, height } = entry.contentRect;
			setBox((now) =>
				now.width === Math.floor(width) && now.height === Math.floor(height)
					? now
					: { width: Math.floor(width), height: Math.floor(height) },
			);
		});
		observer.observe(el);
		return () => observer.disconnect();
	}, [element]);
	return box;
}

// Whether the element is on screen, kept in a ref so a change does not render again.
export function useVisible(element: RefObject<HTMLElement | null>): RefObject<boolean> {
	const visible = useRef(true);
	useEffect(() => {
		const el = element.current;
		if (!el || typeof IntersectionObserver === "undefined") return;
		const observer = new IntersectionObserver(([entry]) => {
			if (entry) visible.current = entry.isIntersecting;
		});
		observer.observe(el);
		return () => observer.disconnect();
	}, [element]);
	return visible;
}
