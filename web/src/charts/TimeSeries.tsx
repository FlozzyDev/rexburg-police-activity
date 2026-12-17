import { line } from "d3-shape";
import { useId } from "react";
import { formatMonth, formatNumber, reports } from "../lib/format";
import { DURATION, EASE_ENTER, staggered, useEntrance } from "../lib/motion";
import axes from "./axes.module.css";
import { ChartFrame, type FrameText, type TableView } from "./ChartFrame";
import { axisRoom, Baseline, YGrid } from "./Grid";
import { Tooltip, useTooltip, useWidth } from "./interaction";
import {
	gapNote,
	labelSpot,
	linear,
	monthTicks,
	runs,
	textFits,
	textWidth,
	throughLabel,
	valueTicks,
} from "./scales";
import styles from "./TimeSeries.module.css";

export type MonthPoint = { month: string; count: number | null };

type Props = FrameText & {
	points: MonthPoint[];
	// The last point covers only part of its month, up to this date.
	partialThrough?: string;
};

const HEIGHT = 220;
const TOP = 24;
const AXIS = 28;
const SIDE = 8;
// Below this many px per month only some points carry a marker.
const MARKER_ROOM = 14;
// The side of a square marker.
const MARK = 7;
const UNPUBLISHED = "not published";

type Row = MonthPoint & { partial: boolean };

export function monthValue(row: Row, partialThrough?: string): string {
	if (row.count === null) return "No report";
	const n = formatNumber(row.count);
	return row.partial && partialThrough ? `${n} (${throughLabel(partialThrough)})` : n;
}

export function timeSeriesTable(points: MonthPoint[], partialThrough?: string): TableView<Row> {
	const rows = points.map((p, i) => ({
		...p,
		partial: partialThrough !== undefined && i === points.length - 1,
	}));
	return {
		rows,
		rowKey: (r) => r.month,
		columns: [
			{ key: "month", label: "Month", cell: (r) => formatMonth(r.month) },
			{
				key: "count",
				label: "Reports",
				numeric: true,
				cell: (r) => monthValue(r, partialThrough),
			},
		],
	};
}

// Which points get a marker: all when there is room, else those a line cannot show on its own.
export function markedPoints(values: (number | null)[], step: number): Set<number> {
	if (step >= MARKER_ROOM) {
		return new Set(values.flatMap((v, i) => (v === null ? [] : [i])));
	}
	const all = runs(values);
	const marked = new Set(all.flatMap((run) => (run.length === 1 ? run : [])));
	const last = all[all.length - 1]?.at(-1);
	if (last !== undefined) marked.add(last);
	return marked;
}

// Each run of months no report covers, as a band from halfway before its first month to halfway
// after its last, kept inside the plot.
export function unpublishedBands(
	values: readonly (number | null)[],
	x: (index: number) => number,
	step: number,
	plot: { left: number; right: number },
): { from: number; x: number; width: number }[] {
	const bands: { from: number; x: number; width: number }[] = [];
	values.forEach((value, i) => {
		if (value !== null || (i > 0 && values[i - 1] === null)) return;
		let end = i;
		while (values[end + 1] === null) end += 1;
		const from = Math.max(plot.left, x(i) - step / 2);
		const to = Math.min(plot.right, x(end) + step / 2);
		bands.push({ from: i, x: from, width: Math.max(0, to - from) });
	});
	return bands;
}

// Inside the band, near its top, when the words fit; otherwise above the plot from the band's
// left edge (from its right edge near the end), so a narrow band is never read as a bar.
export function unpublishedLabel(
	band: { x: number; width: number },
	chartWidth: number,
): { x: number; y: number; textAnchor: "middle" | "start" | "end" } {
	if (textFits(UNPUBLISHED, band.width)) {
		return { x: band.x + band.width / 2, y: TOP + 16, textAnchor: "middle" };
	}
	const fitsRight = band.x + textWidth(UNPUBLISHED) <= chartWidth;
	return fitsRight
		? { x: band.x, y: TOP - 8, textAnchor: "start" }
		: { x: band.x + band.width, y: TOP - 8, textAnchor: "end" };
}

function drawIn(svg: SVGSVGElement) {
	for (const path of svg.querySelectorAll("[data-line]")) {
		path.animate(
			[
				{ strokeDasharray: "1 1", strokeDashoffset: 1 },
				{ strokeDasharray: "1 1", strokeDashoffset: 0 },
			],
			{
				duration: DURATION.line,
				easing: EASE_ENTER,
				fill: "backwards",
			},
		);
	}
	staggered(svg.querySelectorAll("[data-mark]"), [{ opacity: 0 }, { opacity: 1 }], {
		duration: DURATION.rule,
		stagger: DURATION.line / Math.max(1, svg.querySelectorAll("[data-mark]").length),
	});
}

export function TimeSeries({ points, partialThrough, ...frame }: Props) {
	const [ref, width] = useWidth<HTMLDivElement>();
	const tip = useTooltip(ref);
	const svgRef = useEntrance<SVGSVGElement>(drawIn);
	const hatch = `hatch-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

	const values = points.map((p) => p.count);
	const present = values.filter((v): v is number => v !== null);
	const top = Math.max(0, ...present);
	const ticks = valueTicks(top);
	const yMax = ticks[ticks.length - 1] ?? 1;
	const n = points.length;
	const left = axisRoom(ticks) + SIDE;
	const plotWidth = width - left - SIDE;
	const step = n > 1 ? plotWidth / (n - 1) : 0;
	const x = (i: number) => (n > 1 ? left + i * step : left + plotWidth / 2);
	const y = linear([0, yMax], [HEIGHT - AXIS, TOP]);
	const partial = partialThrough !== undefined && n > 0;
	const last = n - 1;

	const path = line<number | null>()
		.defined((v) => v !== null)
		.x((_, i) => x(i))
		.y((v) => y(v ?? 0));
	const whole = path(partial ? values.map((v, i) => (i === last ? null : v)) : values) ?? "";
	const before = values[last - 1];
	const lastValue = values[last];
	const partialSegment =
		partial && before != null && lastValue != null
			? `M${x(last - 1)},${y(before)}L${x(last)},${y(lastValue)}`
			: null;

	const spot =
		partial && lastValue != null && partialThrough
			? labelSpot(
					{ x: x(last), y: y(lastValue) },
					values.map((v, i) => (v === null ? null : { x: x(i), y: y(v) })),
					throughLabel(partialThrough),
					{ left, right: width, top: 0, bottom: HEIGHT - AXIS },
				)
			: null;

	const bands = unpublishedBands(values, x, Math.max(step, 8), { left, right: width - SIDE });
	const marked = markedPoints(values, step);
	const activeIndex = points.findIndex((p) => p.month === tip.active);
	if (activeIndex >= 0 && values[activeIndex] !== null) marked.add(activeIndex);

	const gaps = gapNote(points);
	const peak = present.length > 0 ? points.find((p) => p.count === top) : undefined;
	const summary = [
		n > 0
			? `Reports each month from ${formatMonth(points[0]?.month ?? "")} to ${formatMonth(points[last]?.month ?? "")}.`
			: "",
		peak ? `The most was ${formatNumber(top)} in ${formatMonth(peak.month)}.` : "",
		gaps ?? "",
	].join(" ");

	return (
		<ChartFrame
			{...frame}
			table={timeSeriesTable(points, partialThrough)}
			notes={[
				gaps,
				partial && partialThrough
					? `The last month runs ${throughLabel(partialThrough)}, so it is drawn lighter and is not a whole month.`
					: null,
			]}
		>
			<div ref={ref} className={axes.plot}>
				<svg ref={svgRef} className={axes.svg} width={width} height={HEIGHT}>
					<title>{summary}</title>
					<defs>
						<pattern
							id={hatch}
							className={styles.hatch}
							width={6}
							height={6}
							patternUnits="userSpaceOnUse"
							patternTransform="rotate(45)"
						>
							<line x1={0} y1={0} x2={0} y2={6} />
						</pattern>
					</defs>
					<YGrid ticks={ticks} y={y} width={width} />
					{bands.map((b) => (
						<g key={b.from} data-unpublished="">
							<rect
								x={b.x}
								width={b.width}
								y={TOP}
								height={HEIGHT - AXIS - TOP}
								fill={`url(#${hatch})`}
							/>
							<text
								className={`${axes.tick} ${styles.unpublishedLabel}`}
								{...unpublishedLabel(b, width)}
							>
								{UNPUBLISHED}
							</text>
						</g>
					))}
					<Baseline y={HEIGHT - AXIS} width={width} />
					{monthTicks(
						points.map((p) => p.month),
						plotWidth,
					).map((t) => (
						<text
							key={t.index}
							className={axes.tick}
							x={x(t.index)}
							y={HEIGHT - AXIS + 18}
							textAnchor={t.anchor}
						>
							{t.label}
						</text>
					))}
					{activeIndex >= 0 ? (
						<line
							className={axes.guide}
							x1={x(activeIndex)}
							x2={x(activeIndex)}
							y1={TOP}
							y2={HEIGHT - AXIS}
						/>
					) : null}
					<path
						className={styles.line}
						d={whole}
						style={whole ? { d: `path("${whole}")` } : undefined}
						pathLength={1}
						data-line=""
					/>
					{partialSegment ? <path className={styles.partialLine} d={partialSegment} /> : null}
					{points.map((p, i) =>
						p.count !== null && marked.has(i) ? (
							<rect
								key={p.month}
								className={partial && i === last ? styles.hollow : styles.marker}
								x={-MARK / 2}
								y={-MARK / 2}
								width={MARK}
								height={MARK}
								style={{ transform: `translate(${x(i)}px, ${y(p.count)}px)` }}
								data-mark=""
								data-x={x(i)}
							/>
						) : null,
					)}
					{spot && partialThrough ? (
						<text className={axes.tick} x={spot.x} y={spot.y} textAnchor={spot.anchor}>
							{throughLabel(partialThrough)}
						</text>
					) : null}
					<g>
						{points.map((p, i) => {
							const partialPoint = partial && i === last;
							const value = p.count === null ? "No report published" : reports(p.count);
							const label =
								partialPoint && partialThrough
									? `${formatMonth(p.month)}, ${throughLabel(partialThrough)}`
									: formatMonth(p.month);
							const props = tip.mark(p.month, { value, label }, `${label}: ${value}`, {
								x: x(i),
								y: p.count === null ? y(yMax / 2) : y(p.count) - 8,
							});
							return (
								<rect
									key={p.month}
									className={`${axes.hit} ${styles.month}`}
									x={x(i) - Math.max(step, 8) / 2}
									width={Math.max(step, 8)}
									y={TOP}
									height={HEIGHT - AXIS - TOP}
									{...props}
									tabIndex={p.count === null ? -1 : 0}
								/>
							);
						})}
					</g>
				</svg>
				<Tooltip shown={tip.shown} />
			</div>
		</ChartFrame>
	);
}
