import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import type { ReportRow } from "../../../src/api/types";
import { Notice } from "../components/Notice";
import { useBox, usePalette } from "../ledger/hooks";
import type { LayoutSpec, Placed } from "../ledger/layouts";
import { summarise } from "../ledger/summary";
import { formatDate, reports as nReports } from "../lib/format";
import { usePrefersReducedMotion } from "../lib/motion";
import { hasWebGL, raiseOffered } from "./gate";
import styles from "./RaiseStage.module.css";
import type { RaisedScene, SceneOptions } from "./scene";
import type { Column } from "./skyline";

export type SceneModule = { createScene: (options: SceneOptions) => RaisedScene };

type Props = {
	reports: readonly ReportRow[] | null;
	placed: Placed | null;
	// Whether the flat wall is the calendar now; the raised view is offered only for it.
	calendar: boolean;
	children: ReactNode;
	// Three.js arrives only when Raise is pressed.
	load?: () => Promise<SceneModule>;
};

type Phase = "flat" | "starting" | "raising" | "raised" | "flattening";

const WALL: LayoutSpec = { name: "wall" };
// --duration-out: the flat canvas and the raised one cross-fade at the same pixels.
const FADE = 200;
export const CAPTION =
	"The raised view shows the same reports as the flat wall. A column's height is the number of reports that day.";
export const FALLBACK = "The raised view could not start in this browser, so the wall stays flat.";

const loadScene = () => import("./scene");
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// The flat wall with a "Raise" control beside it, which stands each day's reports up as a column
// in a WebGL view of the same marks, and "Flatten", which lays them down again.
export function RaiseStage({ reports, placed, calendar, children, load = loadScene }: Props) {
	const area = useRef<HTMLDivElement>(null);
	const flat = useRef<HTMLDivElement>(null);
	const layer = useRef<HTMLDivElement>(null);
	const probe = useRef<HTMLSpanElement>(null);
	const palette = usePalette(probe);
	const box = useBox(area);
	const reduced = usePrefersReducedMotion();
	const [webgl] = useState(() => typeof window !== "undefined" && hasWebGL(window));
	const [phase, setPhase] = useState<Phase>("flat");
	const [shown, setShown] = useState(false);
	const [failed, setFailed] = useState(false);
	const [hover, setHover] = useState<{ column: Column; x: number; y: number } | null>(null);
	const scene = useRef<RaisedScene | null>(null);
	// Bumped whenever a raise or flatten is abandoned, so its later steps do nothing.
	const run = useRef(0);
	const root = useRef<HTMLDivElement>(null);
	const button = useRef<HTMLButtonElement>(null);
	const refocus = useRef(false);

	const available = raiseOffered({ reducedMotion: reduced, webgl, width: box.width });
	const offered = available && calendar && reports !== null && placed !== null;
	const summary = useMemo(
		() => (reports && placed ? summarise(reports, WALL, placed).sentence : ""),
		[reports, placed],
	);

	// When the view lays itself down while focus is in it, focus goes to the Raise button.
	const drop = () => {
		const focused = document.activeElement;
		if (focused && focused !== button.current && root.current?.contains(focused))
			refocus.current = true;
		run.current++;
		scene.current?.dispose();
		scene.current = null;
		setShown(false);
		setHover(null);
		setPhase("flat");
	};

	const fail = () => {
		drop();
		setFailed(true);
	};

	const raise = async () => {
		const host = layer.current;
		const canvas = flat.current?.querySelector("canvas");
		if (phase !== "flat" || !reports || !placed || !palette || !host || !area.current) return;
		const me = ++run.current;
		setFailed(false);
		setPhase("starting");
		let module: SceneModule;
		try {
			module = await load();
		} catch {
			if (me === run.current) fail();
			return;
		}
		if (me !== run.current) return;
		const at = area.current.getBoundingClientRect();
		const wall = canvas?.getBoundingClientRect() ?? at;
		try {
			scene.current = module.createScene({
				host,
				reports,
				placed,
				palette,
				origin: { x: wall.left - at.left, y: wall.top - at.top },
				label: summary,
				onHover: (column, point) => setHover(column && point ? { column, ...point } : null),
				onLost: fail,
			});
		} catch {
			fail();
			return;
		}
		setShown(true);
		await wait(FADE);
		if (me !== run.current) return;
		setPhase("raising");
		await scene.current?.raise();
		if (me !== run.current) return;
		setPhase("raised");
	};

	const flatten = async () => {
		if (phase !== "raised" || !scene.current) return;
		// The Flatten and Reset buttons go as soon as the move starts.
		if (root.current?.contains(document.activeElement)) refocus.current = true;
		const me = run.current;
		setPhase("flattening");
		setHover(null);
		await scene.current.flatten();
		if (me !== run.current) return;
		setShown(false);
		await wait(FADE);
		if (me !== run.current) return;
		drop();
	};

	// Leaving the calendar, or the conditions for the view, lays the wall down at once.
	// biome-ignore lint/correctness/useExhaustiveDependencies: drop reads only refs and setters.
	useEffect(() => {
		if (!offered && phase !== "flat") drop();
	}, [offered, phase]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: drop reads only refs and setters.
	useEffect(() => drop, []);

	useEffect(() => {
		if (phase !== "flat" || !refocus.current) return;
		refocus.current = false;
		const target = button.current;
		if (target && target.checkVisibility?.() !== false) target.focus({ preventScroll: true });
		else flat.current?.querySelector("canvas")?.focus({ preventScroll: true });
	}, [phase]);

	useEffect(() => {
		if (palette) scene.current?.setPalette(palette);
	}, [palette]);

	useEffect(() => {
		if (box.width > 0) scene.current?.resize();
	}, [box]);

	const up = phase !== "flat";
	const busy = phase === "starting" || phase === "raising" || phase === "flattening";

	return (
		<div ref={root} className={styles.raise}>
			<span ref={probe} className={styles.probe} aria-hidden="true" />
			<div ref={area} className={styles.area}>
				<div
					ref={flat}
					className={styles.flat}
					data-hidden={shown || undefined}
					inert={up || undefined}
				>
					{children}
				</div>
				<div ref={layer} className={styles.layer} data-shown={shown || undefined} />
				{hover ? (
					<p className={styles.hover} style={{ left: hover.x, top: hover.y }}>
						{formatDate(hover.column.date)}: {nReports(hover.column.count)}
					</p>
				) : null}
			</div>
			<p className={styles.said} aria-live="polite">
				{hover ? `${formatDate(hover.column.date)}: ${nReports(hover.column.count)}` : ""}
			</p>
			{available || up ? (
				<div className={styles.controls} data-hidden={!offered || undefined}>
					<button
						ref={button}
						type="button"
						className={styles.control}
						aria-pressed={up}
						aria-disabled={busy || undefined}
						onClick={() => (up ? flatten() : raise())}
					>
						Raise
					</button>
					{phase === "raised" ? (
						<>
							<button
								type="button"
								className={styles.control}
								onClick={() => scene.current?.reset()}
							>
								Reset view
							</button>
							<button type="button" className={styles.control} onClick={flatten}>
								Flatten
							</button>
						</>
					) : null}
					{up ? <p className={styles.caption}>{CAPTION}</p> : null}
				</div>
			) : null}
			{failed ? (
				<Notice kind="empty" title={FALLBACK}>
					<p>The flat wall shows every report.</p>
				</Notice>
			) : null}
		</div>
	);
}
