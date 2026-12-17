import { type KeyboardEvent, type PointerEvent, useId, useRef } from "react";
import axes from "../charts/axes.module.css";
import { useWidth } from "../charts/interaction";
import { textFits } from "../charts/scales";
import { dayNumber } from "../ledger/dates";
import {
	type Bucket,
	dateAt,
	dragged,
	grabbed,
	moved,
	resized,
	type Scale,
	scaleFor,
	stepped,
	unpublishedRuns,
	xOf,
} from "../lib/brush";
import type { DataRange } from "../lib/explore";
import { formatDate, formatNumber } from "../lib/format";
import { addDays, clampDate, type Period } from "../lib/periods";
import styles from "./ExploreBrush.module.css";

type Props = {
	range: DataRange;
	weeks: Bucket[] | null;
	months: Bucket[];
	selection: Period;
	compare?: Period;
	onChange: (period: Period) => void;
	// A drag or a run of key presses starts; `pointer` tells which.
	onStart: (pointer: boolean) => void;
	// The pointer let go after moving the period.
	onRelease: () => void;
};

// Below this width a week is too thin to draw, so the timeline counts months.
const WEEKS_FROM = 500;
// The timeline is the page's main instrument: tall on a wide screen, shorter on a phone.
const HEIGHT = { wide: 132, narrow: 84 };
const WIDE = 900;
const TOP = 18;
// Room for a handle on each side of a label inside the plot; a band narrower than that labels
// itself above the plot, where a handle cannot cover it.
const HANDLE_ROOM = 40;
const AXIS = 18;
const REACH = { mouse: 6, touch: 14 };
// A press that moves less than this is a tap, not a new selection.
const SLOP = 3;
const UNPUBLISHED = "not published";

type Drag = {
	mode: "from" | "to" | "move" | "new";
	x0: number;
	start: Period;
	live: boolean;
};

function within(range: DataRange, p: Period): Period {
	return {
		from: clampDate(p.from, range.first, range.last),
		to: clampDate(p.to, range.first, range.last),
	};
}

function spanX(s: Scale, p: Period) {
	const x = xOf(s, p.from);
	return { x, width: Math.max(1, xOf(s, addDays(p.to, 1)) - x) };
}

// The whole span as columns of reports, with the chosen period on it: drag across to choose, drag
// the selection to move it, drag an edge or use its slider to change one end.
export function ExploreBrush({
	range,
	weeks,
	months,
	selection,
	compare,
	onChange,
	onStart,
	onRelease,
}: Props) {
	const [ref, width] = useWidth<HTMLDivElement>();
	const hatch = `brush-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
	const drag = useRef<Drag | null>(null);
	const s = scaleFor(range, 0, Math.max(1, width));
	const buckets = weeks && width >= WEEKS_FROM ? weeks : months;
	const unit = buckets === weeks ? "week" : "month";
	const max = Math.max(1, ...buckets.map((b) => b.count ?? 0));
	const height = width >= WIDE ? HEIGHT.wide : HEIGHT.narrow;
	const plot = height - AXIS - TOP;
	const sel = within(range, selection);
	const box = spanX(s, sel);
	const other = compare ? within(range, compare) : null;
	const years = [...new Set(buckets.map((b) => b.from.slice(0, 4)))].map((y) =>
		clampDate(`${y}-01-01`, range.first, range.last),
	);

	const xIn = (event: PointerEvent) =>
		event.clientX - (ref.current?.getBoundingClientRect().left ?? 0);

	const down = (event: PointerEvent<HTMLDivElement>) => {
		if (event.button !== 0) return;
		const x = xIn(event);
		const reach = event.pointerType === "touch" ? REACH.touch : REACH.mouse;
		drag.current = { mode: grabbed(s, sel, x, reach), x0: x, start: sel, live: false };
		onStart(true);
		event.currentTarget.setPointerCapture?.(event.pointerId);
	};

	const move = (event: PointerEvent<HTMLDivElement>) => {
		const d = drag.current;
		if (!d) return;
		const x = xIn(event);
		if (!d.live && Math.abs(x - d.x0) < SLOP) return;
		d.live = true;
		if (d.mode === "new") onChange(dragged(s, d.x0, x));
		else if (d.mode === "move")
			onChange(moved(s, d.start, dayNumber(dateAt(s, x)) - dayNumber(dateAt(s, d.x0))));
		else onChange(resized(d.start, d.mode, dateAt(s, x)));
	};

	const up = () => {
		const moved = drag.current?.live;
		drag.current = null;
		if (moved) onRelease();
	};

	const key = (edge: "from" | "to") => (event: KeyboardEvent<HTMLDivElement>) => {
		const value = sel[edge];
		const next =
			edge === "from"
				? stepped(value, event.key, range.first, sel.to)
				: stepped(value, event.key, sel.from, range.last);
		if (next === null) return;
		event.preventDefault();
		if (next !== value) onChange({ ...sel, [edge]: next });
	};

	const handle = (edge: "from" | "to") => {
		const date = sel[edge];
		const x = edge === "from" ? box.x : box.x + box.width;
		return (
			<div
				key={edge}
				role="slider"
				tabIndex={0}
				className={styles.handle}
				style={{ left: x }}
				aria-label={edge === "from" ? "Start of the period" : "End of the period"}
				aria-valuemin={dayNumber(edge === "from" ? range.first : sel.from)}
				aria-valuemax={dayNumber(edge === "from" ? sel.to : range.last)}
				aria-valuenow={dayNumber(date)}
				aria-valuetext={formatDate(date)}
				aria-orientation="horizontal"
				onKeyDown={key(edge)}
				onFocus={() => onStart(false)}
			/>
		);
	};

	return (
		<figure className={styles.brush}>
			<figcaption className={styles.caption}>
				Every report, by {unit}. Drag across the timeline to choose a period, drag the period to
				move it, or drag its edges.
			</figcaption>
			<div
				ref={ref}
				className={styles.plot}
				onPointerDown={down}
				onPointerMove={move}
				onPointerUp={up}
				onPointerCancel={up}
			>
				<svg className={axes.svg} width={width} height={height} aria-hidden="true">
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
					{unpublishedRuns(buckets).map((run) => {
						const r = spanX(s, run);
						return (
							<g key={run.from} data-unpublished="">
								<rect x={r.x} y={TOP} width={r.width} height={plot} fill={`url(#${hatch})`} />
								{textFits(UNPUBLISHED, r.width) ? (
									<text
										className={`${axes.tick} ${styles.unpublished}`}
										x={r.x + r.width / 2}
										{...(textFits(UNPUBLISHED, r.width, HANDLE_ROOM)
											? { y: TOP + plot / 2, dominantBaseline: "middle" }
											: { y: TOP - 6 })}
										textAnchor="middle"
									>
										{UNPUBLISHED}
									</text>
								) : null}
							</g>
						);
					})}
					{buckets.map((b) => {
						if (!b.count) return null;
						const r = spanX(s, b);
						const h = (b.count / max) * plot;
						const inside = b.to >= sel.from && b.from <= sel.to;
						return (
							<rect
								key={b.from}
								className={inside ? styles.column : `${styles.column} ${styles.outside}`}
								x={r.x}
								y={TOP + plot - h}
								width={Math.max(1, r.width - (r.width > 3 ? 1 : 0))}
								height={h}
							/>
						);
					})}
					{other ? (
						<g>
							<rect className={styles.other} {...spanX(s, other)} y={TOP} height={plot} />
							<text className={axes.label} x={spanX(s, other).x} y={TOP - 6}>
								B
							</text>
						</g>
					) : null}
					<rect className={styles.selection} x={box.x} width={box.width} y={TOP} height={plot} />
					{compare ? (
						<text className={axes.label} x={box.x} y={TOP - 6}>
							A
						</text>
					) : null}
					<line
						className={axes.baseline}
						x1={0}
						x2={width}
						y1={TOP + plot + 1}
						y2={TOP + plot + 1}
					/>
					{years.map((date) => (
						<text key={date} className={axes.tick} x={xOf(s, date)} y={height - 2}>
							{date.slice(0, 4)}
						</text>
					))}
				</svg>
				{handle("from")}
				{handle("to")}
			</div>
			<p className={styles.summary}>
				{formatNumber(buckets.reduce((sum, b) => sum + (b.count ?? 0), 0))} reports from{" "}
				{formatDate(range.first)} to {formatDate(range.last)}, {buckets.length} {unit}s.
			</p>
		</figure>
	);
}
