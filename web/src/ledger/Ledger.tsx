import { type KeyboardEvent, type MouseEvent, useEffect, useMemo, useRef, useState } from "react";
import type { ReportRow } from "../../../src/api/types";
import { formatDate } from "../lib/format";
import { GROUPS, groupInfo, groupRank } from "../lib/groups";
import { useBox, usePalette, useVisible } from "./hooks";
import styles from "./Ledger.module.css";
import { type LayoutSpec, layout, type Placed, reportDays } from "./layouts";
import { DPR_CAP, type Highlight, highlighted, paint, type Scene } from "./paint";

import { buildIndex, pickAt, stepDay, stepReport } from "./pick";
import { markLine } from "./summary";
import { dateDelays, emptyFrame, MARKS, tween } from "./tween";

export type { Highlight } from "./paint";

type Props = {
	// In date order, then id.
	reports: readonly ReportRow[];
	// A new object is a new arrangement: keep it in state or memo so it is not rebuilt each render.
	layout: LayoutSpec;
	colour?: "group" | "ink";
	highlight?: Highlight;
	onPick?: (report: ReportRow | null) => void;
	onPlaced?: (placed: Placed) => void;
	// The most height the arrangement may take; it takes less when it needs less.
	maxHeight: number;
};

const PICK_CELL = 16;

function reducedMotion(): boolean {
	return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

// Every report as one mark on a canvas, moving between arrangements.
export function Ledger({
	reports,
	layout: spec,
	colour = "group",
	highlight,
	onPick,
	onPlaced,
	maxHeight,
}: Props) {
	const root = useRef<HTMLDivElement>(null);
	const canvas = useRef<HTMLCanvasElement>(null);
	const probe = useRef<HTMLSpanElement>(null);
	const { width } = useBox(root);
	const palette = usePalette(probe);
	const [active, setActive] = useState(-1);
	const [pinned, setPinned] = useState(-1);

	const days = useMemo(() => reportDays(reports), [reports]);
	const delays = useMemo(() => dateDelays(days), [days]);
	const dates = useMemo(() => reports.map((r) => r.date), [reports]);
	const colours = useMemo(
		() => Uint8Array.from(reports, (r) => (colour === "ink" ? GROUPS.length : groupRank(r.group))),
		[reports, colour],
	);
	const lit = useMemo(() => highlighted(reports, highlight), [reports, highlight]);
	// A theme change brings new colours but the same face: only a new face lays the marks out again.
	const metricsKey = palette ? `${palette.metrics.lineHeight}:${palette.metrics.charWidth}` : "";
	// biome-ignore lint/correctness/useExhaustiveDependencies: memoised on the metrics' values, not the object.
	const metrics = useMemo(() => palette?.metrics, [metricsKey]);
	const placed = useMemo(
		() =>
			metrics && width > 0
				? layout(reports, { width, height: maxHeight }, spec, metrics, days)
				: null,
		[reports, width, maxHeight, spec, metrics, days],
	);
	// While marks move between arrangements of different heights the canvas holds the taller one.
	const [height, setHeight] = useState(0);
	const box = useMemo(() => ({ width, height }), [width, height]);
	const index = useMemo(
		() => (placed ? buildIndex(placed.positions, placed.sizes, PICK_CELL) : null),
		[placed],
	);

	const scene = useRef<Scene | null>(null);
	const motion = useRef<{ raf: number } | null>(null);
	const visible = useVisible(root);
	const arranged = useRef<{ spec: LayoutSpec; width: number; maxHeight: number } | null>(null);
	const live = useRef({ box, palette, colours, lit, ring: -1 });
	live.current = { box, palette, colours, lit, ring: pinned >= 0 ? pinned : active };

	const draw = () => {
		const c = canvas.current;
		const { box: b, palette: p, colours: k, lit: l, ring } = live.current;
		if (c && p && scene.current) paint(c, b, scene.current, p, k, l, ring);
	};

	useEffect(() => {
		const c = canvas.current;
		if (!c) return;
		const dpr = Math.min(DPR_CAP, window.devicePixelRatio || 1);
		c.width = Math.round(box.width * dpr);
		c.height = Math.round(box.height * dpr);
	}, [box]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: a new arrangement starts a move; draw reads the rest from refs.
	useEffect(() => {
		if (!placed) return;
		onPlaced?.(placed);
		const count = reports.length;
		const previous = scene.current;
		if (motion.current) cancelAnimationFrame(motion.current.raf);
		motion.current = null;
		const now = { labels: placed.labels, bands: placed.bands, alpha: 1 };
		const settle = () => {
			const frame = emptyFrame(count);
			frame.positions.set(placed.positions);
			frame.sizes.set(placed.sizes);
			for (let i = 0; i < count; i++)
				frame.alpha[i] = Number.isNaN(placed.positions[2 * i] as number) ? 0 : 1;
			scene.current = { frame, now, old: null };
			setHeight(placed.height);
			draw();
		};
		const last = arranged.current;
		arranged.current = { spec, width, maxHeight };
		// The same arrangement laid out again (a new face, say) and one made off-screen do not move.
		const same = last?.spec === spec && last.width === width && last.maxHeight === maxHeight;
		if (
			!previous ||
			previous.frame.alpha.length !== count ||
			same ||
			!visible.current ||
			reducedMotion()
		) {
			settle();
			return;
		}
		setHeight((h) => Math.max(h, placed.height));
		const from = {
			positions: previous.frame.positions.slice(),
			sizes: previous.frame.sizes.slice(),
			alpha: previous.frame.alpha.slice(),
		};
		for (let i = 0; i < count; i++) {
			if ((previous.frame.alpha[i] ?? 0) <= 0) {
				from.positions[2 * i] = Number.NaN;
				from.positions[2 * i + 1] = Number.NaN;
			}
		}
		const old = previous.now;
		const frame = emptyFrame(count);
		const start = performance.now();
		const step = (time: number) => {
			const elapsed = time - start;
			const done = tween(from, placed, delays, elapsed, MARKS, frame);
			const t = MARKS.ease(Math.min(1, elapsed / MARKS.duration));
			scene.current = {
				frame,
				now: { ...now, alpha: t },
				old: { ...old, alpha: Math.max(0, 1 - 2 * t) },
			};
			draw();
			if (done) {
				motion.current = null;
				settle();
			} else if (motion.current) motion.current.raf = requestAnimationFrame(step);
		};
		motion.current = { raf: requestAnimationFrame(step) };
		return () => {
			if (motion.current) cancelAnimationFrame(motion.current.raf);
		};
	}, [placed]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: these change what is drawn, not where.
	useEffect(() => {
		if (!motion.current) draw();
	}, [palette, colours, lit, active, pinned, box]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: a new set of reports drops the old selection.
	useEffect(() => {
		setActive(-1);
		setPinned(-1);
	}, [reports]);

	const shownIndex = pinned >= 0 ? pinned : active;
	const report = shownIndex >= 0 ? reports[shownIndex] : undefined;

	const pin = (i: number) => {
		const next = i === pinned ? -1 : i;
		setPinned(next);
		onPick?.(next >= 0 ? (reports[next] ?? null) : null);
	};

	const pointAt = (event: MouseEvent<HTMLCanvasElement>, reach: number) => {
		if (!index) return -1;
		const rect = event.currentTarget.getBoundingClientRect();
		return pickAt(index, event.clientX - rect.left, event.clientY - rect.top, reach);
	};

	const onKeyDown = (event: KeyboardEvent<HTMLCanvasElement>) => {
		if (!placed) return;
		const p = placed.positions;
		const from = shownIndex;
		const moves: Record<string, () => number> = {
			ArrowRight: () => stepReport(p, from, 1),
			ArrowDown: () => stepReport(p, from, 1),
			ArrowLeft: () => stepReport(p, from, -1),
			ArrowUp: () => stepReport(p, from, -1),
			PageDown: () => stepDay(p, dates, from, 1),
			PageUp: () => stepDay(p, dates, from, -1),
			Home: () => stepReport(p, -1, 1),
			End: () => stepReport(p, -1, -1),
		};
		const move = moves[event.key];
		if (move) {
			event.preventDefault();
			setPinned(-1);
			setActive(move());
		} else if (event.key === "Enter" || event.key === " ") {
			event.preventDefault();
			if (shownIndex >= 0) pin(shownIndex);
		} else if (event.key === "Escape") {
			setPinned(-1);
			onPick?.(null);
		}
	};

	const cardAt = (() => {
		if (!placed || shownIndex < 0 || !report) return null;
		const x = placed.positions[2 * shownIndex] as number;
		const y = placed.positions[2 * shownIndex + 1] as number;
		if (Number.isNaN(x)) return null;
		const gap = placed.size + 10;
		return {
			...(x > box.width / 2 ? { right: box.width - x + 10 } : { left: x + gap }),
			...(y > box.height / 2 ? { bottom: box.height - y + 10 } : { top: y + gap }),
		};
	})();

	const marksSaid = placed ? markLine(reports, spec, placed) : `${reports.length} reports.`;

	return (
		<div ref={root} className={styles.ledger} style={{ height }}>
			<span ref={probe} className={styles.probe} aria-hidden="true" />
			{/* biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: the canvas is one widget driven by its own keys. */}
			<canvas
				ref={canvas}
				className={styles.canvas}
				tabIndex={0}
				role="application"
				aria-roledescription="ledger of reports"
				aria-label={`${marksSaid} Arrow keys move by report, Page Up and Page Down by day, Enter pins a report.`}
				onFocus={() => {
					if (shownIndex < 0 && placed) setActive(stepReport(placed.positions, -1, 1));
				}}
				onBlur={() => {
					if (pinned < 0) setActive(-1);
				}}
				onPointerMove={(e) => setActive(pointAt(e, e.pointerType === "touch" ? 8 : 5))}
				onPointerLeave={() => setActive(-1)}
				onClick={(e) => {
					const i = pointAt(e, 8);
					if (i >= 0) pin(i);
					else if (pinned >= 0) pin(pinned);
				}}
				onKeyDown={onKeyDown}
			/>
			<div aria-live="polite">
				{report && cardAt ? (
					<div className={styles.card} style={cardAt} data-pinned={pinned >= 0 || undefined}>
						<p className={styles.date}>{formatDate(report.date)}</p>
						<p className={styles.classification}>
							<span
								className={styles.mark}
								style={{ background: groupInfo(report.group).color }}
								aria-hidden="true"
							/>
							{report.classification || "No classification"}
						</p>
						{report.synopsis ? <p className={styles.synopsis}>{report.synopsis}</p> : null}
					</div>
				) : null}
			</div>
		</div>
	);
}
