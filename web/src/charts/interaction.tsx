import {
	type FocusEvent,
	type PointerEvent,
	type RefObject,
	useCallback,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import styles from "./Tooltip.module.css";

// Used until the container has been measured, and in tests where there is no layout.
const FALLBACK_WIDTH = 640;

export function useWidth<T extends HTMLElement>(): [RefObject<T | null>, number] {
	const ref = useRef<T>(null);
	const [width, setWidth] = useState(FALLBACK_WIDTH);
	useLayoutEffect(() => {
		const element = ref.current;
		if (!element) return;
		const measure = () => {
			const measured = Math.floor(element.getBoundingClientRect().width);
			if (measured > 0) setWidth(measured);
		};
		measure();
		if (typeof ResizeObserver === "undefined") return;
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		return () => observer.disconnect();
	}, []);
	return [ref, width];
}

export type Tip = { value: string; label: string; color?: string };
type Shown = Tip & { key: string; x: number; y: number; align: "start" | "middle" | "end" };

// Hover and keyboard focus share one tooltip per chart. `at` places it in container px; without
// it the tooltip sits above the mark that was reached.
export function useTooltip(container: RefObject<HTMLElement | null>) {
	const [shown, setShown] = useState<Shown | null>(null);

	const show = useCallback(
		(key: string, tip: Tip, target: Element, at?: { x: number; y: number }) => {
			const box = container.current?.getBoundingClientRect();
			if (!box) return;
			const mark = target.getBoundingClientRect();
			const x = at ? at.x : mark.left - box.left + mark.width / 2;
			const y = at ? at.y : mark.top - box.top;
			const align = x < box.width * 0.2 ? "start" : x > box.width * 0.8 ? "end" : "middle";
			setShown({ ...tip, key, x, y, align });
		},
		[container],
	);

	const hide = useCallback(() => setShown(null), []);

	const mark = (key: string, tip: Tip, label: string, at?: { x: number; y: number }) => ({
		tabIndex: 0,
		"aria-label": label,
		onPointerEnter: (e: PointerEvent<Element>) => show(key, tip, e.currentTarget, at),
		onPointerLeave: hide,
		onFocus: (e: FocusEvent<Element>) => show(key, tip, e.currentTarget, at),
		onBlur: hide,
	});

	return { active: shown?.key ?? null, shown, mark };
}

export function Tooltip({ shown }: { shown: Shown | null }) {
	if (!shown) return null;
	return (
		<div
			className={`${styles.tooltip} ${styles[shown.align]}`}
			style={{ left: shown.x, top: shown.y }}
			aria-hidden="true"
		>
			<span className={styles.value}>{shown.value}</span>
			<span className={styles.label}>
				{shown.color ? <span className={styles.key} style={{ background: shown.color }} /> : null}
				{shown.label}
			</span>
		</div>
	);
}
