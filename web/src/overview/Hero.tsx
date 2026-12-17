import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { OverviewResponse, ReportRow } from "../../../src/api/types";
import { BigFigure } from "../components/BigFigure";
import { useBox } from "../ledger/hooks";
import { Ledger } from "../ledger/Ledger";
import type { LayoutSpec, Placed } from "../ledger/layouts";
import { markLine } from "../ledger/summary";
import { formatNumber } from "../lib/format";
import { prefersReducedMotion } from "../lib/motion";
import { heroFigure, heroLead } from "./figures";
import styles from "./Hero.module.css";

const WALL: LayoutSpec = { name: "wall", fill: true };
// The marks arrive in ink, then take their groups' colours once they have faded in.
const INK_FOR = 1200;
// Where Hero.module.css sets the wall beside the words.
const WIDE = "(min-width: 64rem)";

type Props = { o: OverviewResponse; reports: readonly ReportRow[] | null };

// The first screen: the latest month's figure, its sentence, and every report behind them. The
// figure and sentence need only the overview; the marks join them when the reports arrive.
export function Hero({ o, reports }: Props) {
	const figure = heroFigure(o);
	const lead = heroLead(o);
	const hero = useRef<HTMLElement>(null);
	const [top, setTop] = useState(0);
	const wall = useRef<HTMLDivElement>(null);
	const box = useBox(wall);
	const [colour, setColour] = useState<"ink" | "group">("ink");
	const [placed, setPlaced] = useState<Placed | null>(null);

	useEffect(() => {
		if (!reports) return;
		const timer = setTimeout(() => setColour("group"), prefersReducedMotion() ? 0 : INK_FOR);
		return () => clearTimeout(timer);
	}, [reports]);

	// The hero ends at the fold: the window's height less what sits above it.
	useLayoutEffect(() => {
		const element = hero.current;
		if (element) setTop(Math.max(0, element.getBoundingClientRect().top + window.scrollY));
	}, []);

	// On a wide screen, where the words run past the fold, the wall beside them still stops at it.
	const [fold, setFold] = useState(Number.POSITIVE_INFINITY);
	// biome-ignore lint/correctness/useExhaustiveDependencies: measured again when the wall's box changes.
	useLayoutEffect(() => {
		const element = wall.current;
		if (!element) return;
		if (!window.matchMedia?.(WIDE).matches) {
			setFold(Number.POSITIVE_INFINITY);
			return;
		}
		const above = element.getBoundingClientRect().top + window.scrollY;
		setFold(Math.max(0, Math.floor(window.innerHeight - above)));
	}, [box]);

	return (
		<section
			ref={hero}
			className={styles.hero}
			style={{ "--above": `${top}px` } as CSSProperties}
			aria-labelledby="overview-figure"
		>
			<p className={styles.kicker}>Rexburg Police Department, daily activity reports</p>
			{figure ? (
				<h1 id="overview-figure" className={styles.figure}>
					<BigFigure value={figure.value} size="mega" label={figure.label} />
				</h1>
			) : null}
			{lead.comparison ? <p className={styles.lead}>{lead.comparison}</p> : null}
			<div
				className={styles.wall}
				data-colour={reports ? colour : undefined}
				aria-hidden="true"
				inert
			>
				<div ref={wall} className={styles.marks}>
					{reports && box.height > 0 ? (
						<Ledger
							reports={reports}
							layout={WALL}
							colour={colour}
							maxHeight={Math.min(box.height, fold)}
							onPlaced={setPlaced}
						/>
					) : null}
				</div>
			</div>
			{lead.share ? <p className={styles.share}>{lead.share}</p> : null}
			<p className={styles.caption}>
				{reports && placed
					? `Every report as a calendar, ${formatNumber(reports.length)} in all. ${markLine(reports, WALL, placed)}`
					: "\u00a0"}
			</p>
		</section>
	);
}
