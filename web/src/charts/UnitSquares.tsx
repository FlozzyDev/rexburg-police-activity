import { useId } from "react";
import { formatNumber, reports } from "../lib/format";
import { DURATION, staggered, useEntrance } from "../lib/motion";
import { type BarItem, barColour } from "./BarList";
import { ChartFrame, type FrameText, type TableView } from "./ChartFrame";
import styles from "./UnitSquares.module.css";

type Props = FrameText & { items: BarItem[]; colour: "group" | "ink" };

export function unitSquaresTable(items: readonly BarItem[]): TableView<BarItem> {
	return {
		rows: [...items],
		rowKey: (r) => r.key,
		columns: [
			{ key: "label", label: "Name", cell: (r) => r.label },
			{ key: "value", label: "Reports", numeric: true, cell: (r) => formatNumber(r.value) },
		],
	};
}

// Small counts drawn as one square per report, in the order given, the figure after the squares.
export function UnitSquares({ items, colour, ...frame }: Props) {
	const listId = useId();
	const ref = useEntrance<HTMLOListElement>((list) =>
		staggered(
			list.querySelectorAll("[data-unit]"),
			[
				{ opacity: 0, transform: "scale(0)" },
				{ opacity: 1, transform: "scale(1)" },
			],
			{ duration: DURATION.bar, stagger: DURATION.staggerUnit },
		),
	);
	return (
		<ChartFrame {...frame} table={unitSquaresTable(items)}>
			<p id={listId} className="visually-hidden">
				{`${frame.title}. One square for each report.`}
			</p>
			<ol ref={ref} className={styles.list} aria-labelledby={listId}>
				{items.map((item) => (
					<li
						key={item.key}
						className={styles.row}
						aria-label={`${item.label}: ${reports(item.value)}`}
					>
						<span className={styles.name}>{item.label}</span>
						<span className={styles.units} aria-hidden="true">
							{Array.from({ length: item.value }, (_, i) => (
								<span
									// biome-ignore lint/suspicious/noArrayIndexKey: the squares are identical and never reorder.
									key={i}
									data-unit=""
									className={styles.unit}
									style={{ background: barColour(item, colour) }}
								/>
							))}
							<span className={styles.figure}>{formatNumber(item.value)}</span>
						</span>
					</li>
				))}
			</ol>
		</ChartFrame>
	);
}
