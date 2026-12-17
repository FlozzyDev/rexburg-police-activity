import { lazy, type MouseEvent, Suspense, useEffect, useMemo, useRef, useState } from "react";
import type {
	GroupCount,
	MonthResponse,
	OverviewResponse,
	ReportRow,
} from "../../../src/api/types";
import { Button } from "../components/Button";
import { Notice } from "../components/Notice";
import { useBox } from "../ledger/hooks";
import { Ledger } from "../ledger/Ledger";
import { LedgerSummary } from "../ledger/LedgerSummary";
import type { LayoutSpec, Placed } from "../ledger/layouts";
import { markLine } from "../ledger/summary";
import { prefersReducedMotion } from "../lib/motion";
import { RaiseStage } from "../raise/RaiseStage";
import styles from "./Introduction.module.css";
import type { DateRange, Step, StepLayout } from "./steps";

const StepFigure = lazy(() => import("./stepViews").then((m) => ({ default: m.StepFigure })));

const SPECS: Record<StepLayout, LayoutSpec> = {
	wall: { name: "wall" },
	groups: { name: "groups" },
	weekdays: { name: "weekdays" },
	months: { name: "months" },
};

// A step is current while it crosses a line a little below the middle of the window, where the
// text sits on a phone (below the stage) and on a wide screen alike.
const READING_LINE = "-60% 0px -39% 0px";

export type ReportsState =
	| { status: "loading" }
	| { status: "ready"; reports: readonly ReportRow[] }
	| { status: "failed"; retry: () => void };

type Props = {
	steps: Step[];
	o: OverviewResponse;
	groups: readonly GroupCount[] | null;
	month: MonthResponse | null;
	data: ReportsState;
	// The element the skip link moves to.
	after: string;
};

function lit(ranges: DateRange[] | null) {
	if (ranges === null) return undefined;
	return (r: ReportRow) => ranges.some((range) => r.date >= range.from && r.date <= range.to);
}

function useCurrentStep(count: number) {
	const list = useRef<HTMLOListElement>(null);
	const [active, setActive] = useState(0);
	// biome-ignore lint/correctness/useExhaustiveDependencies: a step more or fewer is watched afresh.
	useEffect(() => {
		const root = list.current;
		if (!root || typeof IntersectionObserver === "undefined") return;
		const observer = new IntersectionObserver(
			(entries) => {
				for (const entry of entries) {
					if (entry.isIntersecting) setActive(Number((entry.target as HTMLElement).dataset.step));
				}
			},
			{ rootMargin: READING_LINE },
		);
		for (const step of root.querySelectorAll("[data-step]")) observer.observe(step);
		return () => observer.disconnect();
	}, [count]);
	return { list, active: Math.min(active, count - 1) };
}

// The scrolled introduction: one stage that stays in view while the steps pass beside it (below
// it on a phone). The page scrolls at the reader's speed; each step only sets what the stage shows.
export function Introduction({ steps, o, groups, month, data, after }: Props) {
	const { list, active } = useCurrentStep(steps.length);
	const step = steps[active] as Step;
	const stage = useRef<HTMLDivElement>(null);
	const box = useBox(stage);
	const [placed, setPlaced] = useState<Placed | null>(null);
	const highlight = useMemo(() => lit(step.highlight), [step]);
	const reports = data.status === "ready" ? data.reports : null;
	const figure = (s: Step, as: "chart" | "table") => (
		<Suspense fallback={null}>
			<StepFigure step={s} o={o} groups={groups} month={month} as={as} />
		</Suspense>
	);
	const spec = SPECS[step.layout];
	// The step's own words carry its finding; beside them, once, how the marks stand for the
	// reports, which only the current step's placing can say.
	const summary = useMemo(
		() => (reports && placed ? markLine(reports, spec, placed) : null),
		[reports, spec, placed],
	);

	const skip = (event: MouseEvent<HTMLAnchorElement>) => {
		const target = document.getElementById(after);
		if (!target) return;
		event.preventDefault();
		target.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth" });
		target.focus({ preventScroll: true });
	};

	return (
		<section className={styles.intro} aria-labelledby="intro-heading">
			<div className={styles.head}>
				<h2 id="intro-heading" className={styles.heading}>
					The reports, one mark each
				</h2>
				<a className={styles.skip} href={`#${after}`} onClick={skip}>
					Skip the introduction
				</a>
			</div>
			<div className={styles.body}>
				<div className={styles.stage} data-layout={step.layout}>
					<RaiseStage
						reports={reports}
						placed={placed}
						calendar={active === 0 && spec.name === "wall"}
					>
						<div ref={stage} className={styles.marks}>
							{reports && box.height > 0 ? (
								<Ledger
									reports={reports}
									layout={spec}
									highlight={highlight}
									maxHeight={box.height}
									onPlaced={setPlaced}
								/>
							) : null}
							{data.status === "failed" ? (
								// The notice waits the moment it takes the chart to load, so the two come together.
								<Suspense fallback={null}>
									<div className={styles.fallback}>
										<Notice kind="error" title="The reports could not be loaded.">
											<p>The figures are shown as charts instead of marks.</p>
											<Button onClick={data.retry}>Try again</Button>
										</Notice>
										<StepFigure step={step} o={o} groups={groups} month={month} as="chart" />
									</div>
								</Suspense>
							) : null}
							{data.status === "loading" ? (
								<p className={styles.caption}>The marks appear when the reports have loaded.</p>
							) : null}
						</div>
					</RaiseStage>
				</div>
				<ol ref={list} className={styles.steps}>
					{steps.map((s, i) => (
						<li
							key={s.id}
							data-step={i}
							className={styles.step}
							aria-current={i === active ? "step" : undefined}
						>
							<div className={styles.panel}>
								<p className={styles.label}>
									{String(i + 1).padStart(2, "0")} / {s.label}
								</p>
								<p className={styles.text}>{s.text}</p>
								{i === active && summary ? (
									<LedgerSummary
										sentence={summary}
										chart={figure(s, "chart")}
										table={figure(s, "table")}
									/>
								) : null}
							</div>
						</li>
					))}
				</ol>
			</div>
		</section>
	);
}
