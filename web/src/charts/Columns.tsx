import { formatNumber, reports } from "../lib/format";
import { DURATION, staggered, useEntrance } from "../lib/motion";
import axes from "./axes.module.css";
import { ChartFrame, type FrameText, type TableView } from "./ChartFrame";
import styles from "./Columns.module.css";
import { axisRoom, Baseline, YGrid } from "./Grid";
import { Tooltip, useTooltip, useWidth } from "./interaction";
import { columnTicks, linear, valueTicks } from "./scales";

// `label` is the short axis text ("Mon", "5"); `name` is the full one ("Monday", "5 December 2026").
export type ColumnItem = { key: string; label: string; name: string; value: number };

type Props = FrameText & { items: ColumnItem[]; nameHeading: string };

const HEIGHT = 200;
const TOP = 28;
const AXIS = 28;
const MAX_BAR = 40;
const GAP = 2;

export function columnsTable(items: ColumnItem[], nameHeading: string): TableView<ColumnItem> {
	return {
		rows: items,
		rowKey: (r) => r.key,
		columns: [
			{ key: "name", label: nameHeading, cell: (r) => r.name },
			{ key: "value", label: "Reports", numeric: true, cell: (r) => formatNumber(r.value) },
		],
	};
}

// The first of the largest values; only that column carries its figure.
export function largestIndex(items: readonly ColumnItem[]): number {
	return items.reduce((best, item, i) => (item.value > (items[best]?.value ?? -1) ? i : best), 0);
}

export function Columns({ items, nameHeading, ...frame }: Props) {
	const [ref, width] = useWidth<HTMLDivElement>();
	const tip = useTooltip(ref);

	const ticks = valueTicks(Math.max(0, ...items.map((i) => i.value)));
	const yMax = ticks[ticks.length - 1] ?? 1;
	const y = linear([0, yMax], [HEIGHT - AXIS, TOP]);
	const svgRef = useEntrance<SVGSVGElement>((svg) =>
		staggered(
			svg.querySelectorAll("[data-bar]"),
			[{ transform: "scaleY(0)" }, { transform: "scaleY(1)" }],
			{ duration: DURATION.bar, stagger: DURATION.stagger },
		),
	);
	const left = axisRoom(ticks);
	const band = items.length > 0 ? (width - left) / items.length : 0;
	// A bar never fills its slot: the rest of the band is air, and at least GAP.
	const barWidth = Math.max(1, Math.min(MAX_BAR, band * 0.6, band - GAP));
	const largest = largestIndex(items);
	const peak = items[largest];
	const summary = peak
		? `${frame.title}. ${items.length} columns. The most was ${formatNumber(peak.value)} on ${peak.name}.`
		: frame.title;

	return (
		<ChartFrame {...frame} table={columnsTable(items, nameHeading)}>
			<div ref={ref} className={axes.plot}>
				<svg
					ref={svgRef}
					className={tip.active ? `${axes.svg} ${styles.dimmed}` : axes.svg}
					width={width}
					height={HEIGHT}
				>
					<title>{summary}</title>
					<YGrid ticks={ticks} y={y} width={width} />
					{columnTicks(
						items.map((i) => i.label),
						band,
					).map((t) => (
						<text
							key={t.index}
							className={axes.tick}
							x={left + band * t.index + band / 2}
							y={HEIGHT - AXIS + 18}
							textAnchor="middle"
						>
							{t.label}
						</text>
					))}
					<g>
						{items.map((item, i) => {
							const x = left + band * i + (band - barWidth) / 2;
							const top = y(item.value);
							const active = tip.active === item.key;
							const value = reports(item.value);
							return (
								<g
									key={item.key}
									className={active ? `${styles.column} ${styles.active}` : styles.column}
									{...tip.mark(item.key, { value, label: item.name }, `${item.name}: ${value}`)}
								>
									<rect
										className={`${axes.hit} ${styles.band}`}
										x={left + band * i}
										width={band}
										y={TOP}
										height={HEIGHT - AXIS - TOP}
									/>
									{item.value > 0 ? (
										<rect
											className={styles.bar}
											data-bar=""
											x={x}
											y={top}
											width={barWidth}
											height={HEIGHT - AXIS - top}
											style={{ y: top, height: HEIGHT - AXIS - top }}
										/>
									) : null}
									{i === largest && item.value > 0 ? (
										<text
											className={axes.label}
											x={x + barWidth / 2}
											y={top - 6}
											textAnchor="middle"
										>
											{formatNumber(item.value)}
										</text>
									) : null}
								</g>
							);
						})}
					</g>
					<Baseline y={HEIGHT - AXIS} width={width} />
				</svg>
				<Tooltip shown={tip.shown} />
			</div>
		</ChartFrame>
	);
}
