import { type ReactNode, useRef } from "react";
import { formatNumber } from "../lib/format";
import { DURATION, useEntrance } from "../lib/motion";
import { useOnField } from "./Band";
import styles from "./BigFigure.module.css";

type Props = {
	value: number | string;
	size: "mega" | "display";
	label?: ReactNode;
	// False where the figure arrives already written, grown out of a figure on the page before.
	count?: boolean;
};

const easeOut = (t: number) => 1 - (1 - t) ** 3;

// The figure written at `t` (0 to 1) of the count from zero up to `value`.
export function countAt(value: number, t: number): string {
	return formatNumber(Math.round(value * easeOut(Math.min(1, Math.max(0, t)))));
}

// A figure at mega or display size, with what it counts under it. A number counts up from zero
// once, the first time it is in view; the final value is in the page from the start.
export function BigFigure({ value, size, label, count = true }: Props) {
	const text = typeof value === "number" ? formatNumber(value) : value;
	const onField = useOnField();
	const latest = useRef(text);
	latest.current = text;
	const ref = useEntrance<HTMLSpanElement>((figure) => {
		const node = figure.firstChild;
		if (!count || typeof value !== "number" || value === 0 || !(node instanceof Text)) return;
		const start = performance.now();
		// The final figure's width is held while it counts, so the words beside it stay still.
		figure.style.minWidth = `${figure.getBoundingClientRect().width}px`;
		const step = (now: number) => {
			const t = (now - start) / DURATION.count;
			node.nodeValue = t >= 1 ? latest.current : countAt(value, t);
			if (t < 1) requestAnimationFrame(step);
			else figure.style.minWidth = "";
		};
		requestAnimationFrame(step);
	});
	return (
		<span className={`${styles.figure} ${styles[size]}`}>
			<span ref={ref} className={styles.value}>
				{text}
			</span>
			{label ? (
				<span className={onField ? `${styles.label} ${styles.onField}` : styles.label}>
					{label}
				</span>
			) : null}
		</span>
	);
}
