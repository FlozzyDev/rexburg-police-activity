import { lazy, memo, Suspense, useMemo } from "react";
import type { Filters, MetaResponse, ReportRow } from "../../../src/api/types";
import { BarList } from "../charts/BarList";
import { classificationBars } from "../charts/items";
import { ShareBar } from "../charts/ShareBar";
import { TimeSeries } from "../charts/TimeSeries";
import { BigFigure } from "../components/BigFigure";
import { Chip } from "../components/Chip";
import type { LayoutSpec } from "../ledger/layouts";
import { type DataRange, monthSeries, resultSentence } from "../lib/explore";
import { GROUPS } from "../lib/groups";
import { countByMonth, topClassifications } from "../lib/query";
import type { Shares } from "../seals/seal";
import { Downloads, ExploreLedger } from "./ExploreLedger";
import styles from "./ExploreResults.module.css";

export const SOURCE = "Source: Rexburg Police Department daily activity reports.";
const TOP = 10;

// Loaded only when one classification is chosen: its glossary and seal stay out of the first load.
const WhatItMeans = lazy(() =>
	import("../components/WhatItMeans").then((m) => ({ default: m.WhatItMeans })),
);

export type LayoutChoice = "wall" | "weekdays" | "months" | "groups";
const LAYOUTS: Record<LayoutChoice, LayoutSpec> = {
	wall: { name: "wall" },
	weekdays: { name: "weekdays" },
	months: { name: "months" },
	groups: { name: "groups" },
};
const LAYOUT_LABELS: { name: LayoutChoice; label: string }[] = [
	{ name: "wall", label: "Calendar" },
	{ name: "weekdays", label: "Weekdays" },
	{ name: "months", label: "Months" },
	{ name: "groups", label: "Groups" },
];

export type Seal = { group: string; count: number; largest: number; shares: Shares | null };

export function groupCounts(rows: readonly ReportRow[]) {
	return GROUPS.map((g) => ({ group: g.id, count: rows.filter((r) => r.group === g.id).length }));
}

type AnswerProps = { rows: ReportRow[]; filters: Filters; range: DataRange; seal: Seal | null };

// The figure and its sentence, which follow the period as it is dragged.
export function SingleAnswer({ rows, filters, range, seal }: AnswerProps) {
	const classification = filters.classifications.length === 1 ? filters.classifications[0] : null;
	const said = filters.to && filters.to > range.last ? { ...filters, to: range.last } : filters;
	return (
		<section
			className={seal ? `${styles.answer} ${styles.withSeal}` : styles.answer}
			aria-label="The answer"
		>
			<h2 className="visually-hidden">How many reports match</h2>
			<div className={styles.figure}>
				<BigFigure
					value={rows.length}
					size="mega"
					label={rows.length === 1 ? "report" : "reports"}
				/>
				<p className={styles.sentence} aria-live="polite">
					{resultSentence(rows.length, said, range)}
				</p>
				<Downloads lead="Download these" period={filters} rows={rows} />
			</div>
			{seal && classification !== null && classification !== undefined ? (
				<div className={styles.seal}>
					<p className={styles.kicker}>What this usually means</p>
					<Suspense fallback={null}>
						<WhatItMeans classification={classification} {...seal} />
					</Suspense>
				</div>
			) : null}
		</section>
	);
}

type BodyProps = {
	rows: ReportRow[];
	filters: Filters;
	range: DataRange;
	meta: MetaResponse;
	layout: LayoutChoice;
	onLayout: (layout: LayoutChoice) => void;
};

// The marks and the breakdowns. They follow the address, not each move of a drag.
export const SingleBody = memo(function SingleBody({
	rows,
	filters,
	range,
	meta,
	layout,
	onLayout,
}: BodyProps) {
	const series = monthSeries(filters, range, meta.months, countByMonth(rows));
	const top = useMemo(() => topClassifications(rows, TOP), [rows]);
	const groups = useMemo(() => groupCounts(rows).filter((g) => g.count > 0), [rows]);
	return (
		<>
			<ExploreLedger
				rows={rows}
				spec={LAYOUTS[layout]}
				controls={
					<fieldset className={styles.layouts}>
						<legend className={styles.hidden}>Arrangement</legend>
						{LAYOUT_LABELS.map((l) => (
							<Chip key={l.name} pressed={layout === l.name} onToggle={() => onLayout(l.name)}>
								{l.label}
							</Chip>
						))}
					</fieldset>
				}
			/>

			<div className={styles.charts}>
				<h2 className="visually-hidden">The matching reports in charts</h2>
				<TimeSeries
					title="Reports each month"
					subtitle="The reports that match the filters"
					source={SOURCE}
					points={series.points}
					partialThrough={series.partialThrough}
				/>
				<BarList
					title="Most frequent classifications"
					subtitle={`The ${TOP} most frequent among the reports that match`}
					source={SOURCE}
					items={classificationBars(top)}
					total={rows.length}
					colour="group"
				/>
				{groups.length > 1 ? (
					<div className={styles.wide}>
						<ShareBar
							title="Reports by group"
							subtitle="Share of the reports that match"
							source={SOURCE}
							parts={groups}
						/>
					</div>
				) : null}
			</div>
		</>
	);
});
