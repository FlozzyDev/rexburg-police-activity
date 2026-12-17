import { useId } from "react";
import type { Column } from "../components/DataTable";
import { formatNumber, formatPercent, reports } from "../lib/format";
import { groupInfo } from "../lib/groups";
import { DURATION, staggered, useEntrance } from "../lib/motion";
import styles from "./BarList.module.css";
import { ChartFrame, type FrameText, type TableView } from "./ChartFrame";
import { Tooltip, useTooltip, useWidth } from "./interaction";
import { linear } from "./scales";

export type BarItem = { key: string; label: string; value: number; group?: string };

type Props = FrameText & {
	items: BarItem[];
	// With a total, each bar's share of it is in the tooltip and the table.
	total?: number;
	colour: "group" | "ink";
};

// Below this container width the name sits above its bar.
const NARROW = 520;

export function ranked(items: readonly BarItem[]): BarItem[] {
	return [...items].sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
}

export function barColour(item: BarItem, colour: Props["colour"]): string {
	return colour === "group" ? groupInfo(item.group ?? "other").color : "var(--color-ink)";
}

export function barListTable(
	items: readonly BarItem[],
	colour: Props["colour"],
	total?: number,
): TableView<BarItem> {
	const showGroup =
		colour === "group" && items.some((i) => i.label !== groupInfo(i.group ?? "other").name);
	const columns: Column<BarItem>[] = [{ key: "label", label: "Name", cell: (r) => r.label }];
	if (showGroup) {
		columns.push({ key: "group", label: "Group", cell: (r) => groupInfo(r.group ?? "other").name });
	}
	columns.push({
		key: "value",
		label: "Reports",
		numeric: true,
		sorted: "descending",
		cell: (r) => formatNumber(r.value),
	});
	if (total !== undefined) {
		columns.push({
			key: "share",
			label: "Share",
			numeric: true,
			cell: (r) => formatPercent(r.value / total),
		});
	}
	return { rows: ranked(items), rowKey: (r) => r.key, columns };
}

export function BarList({ items, total, colour, ...frame }: Props) {
	const [ref, width] = useWidth<HTMLDivElement>();
	const tip = useTooltip(ref);
	const listId = useId();
	const rows = ranked(items);
	const max = rows[0]?.value ?? 0;
	const length = linear([0, Math.max(max, 1)], [0, 1]);
	const listRef = useEntrance<HTMLOListElement>((list) =>
		staggered(
			list.querySelectorAll("[data-bar]"),
			[{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }],
			{ duration: DURATION.bar, stagger: DURATION.stagger },
		),
	);
	const dimmed = tip.active !== null;

	return (
		<ChartFrame {...frame} table={barListTable(items, colour, total)}>
			<div ref={ref} className={styles.plot}>
				<p id={listId} className={styles.hidden}>
					{`${frame.title}. ${rows.length} bars, largest first.`}
				</p>
				<ol
					ref={listRef}
					className={[
						styles.list,
						width < NARROW ? styles.narrow : "",
						dimmed ? styles.dimmed : "",
					].join(" ")}
					aria-labelledby={listId}
				>
					{rows.map((item) => {
						const figure = formatNumber(item.value);
						const count = reports(item.value);
						const share = total ? `, ${formatPercent(item.value / total)} of the total` : "";
						const group = colour === "group" ? groupInfo(item.group ?? "other") : null;
						const named = group && group.name !== item.label ? ` (${group.name})` : "";
						const props = tip.mark(
							item.key,
							{
								value: count,
								label: `${item.label}${named}${share}`,
								color: barColour(item, colour),
							},
							`${item.label}${named}: ${count}${share}`,
						);
						return (
							<li
								key={item.key}
								className={tip.active === item.key ? `${styles.row} ${styles.active}` : styles.row}
								{...props}
							>
								<span className={styles.name}>{item.label}</span>
								<span className={styles.track}>
									<span
										className={styles.bar}
										data-bar=""
										style={{
											width: `calc((100% - var(--figure-room)) * ${length(item.value)})`,
											background: barColour(item, colour),
										}}
									/>
									<span className={styles.figure}>{figure}</span>
								</span>
							</li>
						);
					})}
				</ol>
				<Tooltip shown={tip.shown} />
			</div>
		</ChartFrame>
	);
}
