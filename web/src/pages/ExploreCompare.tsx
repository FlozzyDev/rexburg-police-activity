import { type CSSProperties, memo, useMemo } from "react";
import type { ReportRow } from "../../../src/api/types";
import { BigFigure } from "../components/BigFigure";
import { DataTable } from "../components/DataTable";
import type { LayoutSpec } from "../ledger/layouts";
import {
	CHANGE_MIN,
	type Change,
	type Covered,
	changedMost,
	changeWords,
	differenceSentence,
	groupPairs,
	mergeByDate,
	type Pair,
	rateWords,
	weekdayPairs,
} from "../lib/compare";
import { formatNumber, formatPercent } from "../lib/format";
import { groupInfo } from "../lib/groups";
import styles from "./ExploreCompare.module.css";
import { Downloads, ExploreLedger } from "./ExploreLedger";

const CHANGES = 10;
// Periods longer than this are stacked by month rather than drawn as calendars.
const CALENDAR_DAYS = 366;

// `name` labels a figure ("2024"); `phrase` names the period inside a sentence ("in 2024").
export type Side = { name: string; phrase: string; rows: ReportRow[]; covered: Covered };

type Props = { a: Side; b: Side };

const share = (n: number, total: number) => (total > 0 ? n / total : 0);
const sideOf = (s: Side) => ({ phrase: s.phrase, count: s.rows.length, days: s.covered.days });

// The two figures and the difference in words, which follow period A as it is dragged.
export function CompareAnswer({ a, b }: Props) {
	const sideA = sideOf(a);
	const sideB = sideOf(b);
	const equal = sideA.days === sideB.days;
	const notes = [
		...a.covered.notes.map((n) => `A: ${n}`),
		...b.covered.notes.map((n) => `B: ${n}`),
	];
	return (
		<section className={styles.answer} aria-label="The two periods">
			<div className={styles.figures}>
				<SideFigure letter="A" name={a.name} count={sideA.count} days={sideA.days} equal={equal} />
				<SideFigure letter="B" name={b.name} count={sideB.count} days={sideB.days} equal={equal} />
			</div>
			<p className={styles.sentence} aria-live="polite">
				{differenceSentence(sideA, sideB)}
			</p>
			{notes.map((n) => (
				<p key={n} className={styles.note}>
					{n}
				</p>
			))}
			<Downloads lead="Download period A" period={a.covered} rows={a.rows} />
			<Downloads lead="Download period B" period={b.covered} rows={b.rows} />
		</section>
	);
}

// The marks as facing pages and what moved. They follow the address, not each move of a drag.
export const CompareBody = memo(function CompareBody({ a, b }: Props) {
	const daysA = a.covered.days;
	const daysB = b.covered.days;
	const rows = useMemo(() => mergeByDate(a.rows, b.rows), [a.rows, b.rows]);
	const aFrom = a.covered.from;
	const aTo = a.covered.to;
	const bFrom = b.covered.from;
	const bTo = b.covered.to;
	const long = Math.max(daysA, daysB) > CALENDAR_DAYS;
	const spec = useMemo<LayoutSpec>(
		() => ({
			name: "split",
			inner: long ? "months" : "wall",
			a: { label: `A: ${a.name}`, includes: (r) => r.date >= aFrom && r.date <= aTo },
			b: { label: `B: ${b.name}`, includes: (r) => r.date >= bFrom && r.date <= bTo },
		}),
		[long, a.name, b.name, aFrom, aTo, bFrom, bTo],
	);
	const moved = useMemo(
		() => changedMost(a.rows, b.rows, daysA, daysB, CHANGES),
		[a.rows, b.rows, daysA, daysB],
	);
	const totals: [number, number] = [a.rows.length, b.rows.length];
	return (
		<>
			<ExploreLedger rows={rows} spec={spec} />
			<div className={styles.charts}>
				<Paired
					title="Share of reports by group"
					pairs={groupPairs(a.rows, b.rows)}
					totals={totals}
					keyed
				/>
				<Changes {...moved} daysA={daysA} daysB={daysB} />
				<Paired
					title="Share of reports by day of the week"
					pairs={weekdayPairs(a.rows, b.rows)}
					totals={totals}
					upright
				/>
			</div>
		</>
	);
});

type FigureProps = { letter: string; name: string; count: number; days: number; equal: boolean };

function SideFigure({ letter, name, count, days, equal }: FigureProps) {
	return (
		<div className={styles.side}>
			<p className={styles.letter}>{letter}</p>
			<BigFigure value={count} size="display" label={name} />
			<p className={styles.rate}>
				{equal
					? `${formatNumber(days)} days`
					: `${rateWords({ count, days })} a day over ${formatNumber(days)} days`}
			</p>
		</div>
	);
}

type PairedProps = {
	title: string;
	pairs: Pair[];
	totals: [number, number];
	keyed?: boolean;
	upright?: boolean;
};

// A and B as two bars per part, each as its share of its own period, so lengths compare.
function Paired({ title, pairs, totals, keyed, upright }: PairedProps) {
	const shares = pairs.map((p) => [share(p.a, totals[0]), share(p.b, totals[1])] as const);
	const max = Math.max(0.01, ...shares.flat());
	return (
		<figure className={upright ? `${styles.paired} ${styles.upright}` : styles.paired}>
			<figcaption className={styles.title}>{title}</figcaption>
			<p className={styles.legend}>
				<span className={styles.keyA} aria-hidden="true" /> A{" "}
				<span className={styles.keyB} aria-hidden="true" /> B
			</p>
			<ul className={styles.pairs}>
				{pairs.map((p, i) => {
					const [sa, sb] = shares[i] ?? [0, 0];
					return (
						<li key={p.key} className={styles.pair}>
							<span className={styles.name}>
								{keyed ? (
									<span
										className={styles.mark}
										style={{ background: groupInfo(p.key).color }}
										aria-hidden="true"
									/>
								) : null}
								{upright ? p.label.slice(0, 3) : p.label}
							</span>
							<span className={styles.bars}>
								<Bar
									kind="a"
									value={sa / max}
									text={`A ${formatPercent(sa)} (${formatNumber(p.a)})`}
								/>
								<Bar
									kind="b"
									value={sb / max}
									text={`B ${formatPercent(sb)} (${formatNumber(p.b)})`}
								/>
							</span>
							{upright ? <span className={styles.hidden}>{p.label}</span> : null}
						</li>
					);
				})}
			</ul>
			{upright ? (
				<DataTable<Pair>
					caption={`${title}, as figures`}
					columns={[
						{ key: "label", label: "Day", cell: (p) => p.label },
						{
							key: "a",
							label: "A",
							numeric: true,
							cell: (p) => `${formatPercent(share(p.a, totals[0]))} (${formatNumber(p.a)})`,
						},
						{
							key: "b",
							label: "B",
							numeric: true,
							cell: (p) => `${formatPercent(share(p.b, totals[1]))} (${formatNumber(p.b)})`,
						},
					]}
					rows={pairs}
					rowKey={(p) => p.key}
				/>
			) : null}
		</figure>
	);
}

function Bar({ kind, value, text }: { kind: "a" | "b"; value: number; text: string }) {
	return (
		<span className={styles.barRow}>
			<span
				className={kind === "a" ? styles.barA : styles.barB}
				style={{ "--size": value } as CSSProperties}
				aria-hidden="true"
			/>
			<span className={styles.value}>{text}</span>
		</span>
	);
}

type ChangesProps = { changes: Change[]; eligible: number; daysA: number; daysB: number };

// The classifications that moved most, as bars from a zero line: right is more in A.
function Changes({ changes, eligible, daysA, daysB }: ChangesProps) {
	const max = Math.max(...changes.map((c) => Math.abs(c.change)), Number.EPSILON);
	const equal = daysA === daysB;
	return (
		<figure className={styles.changes}>
			<figcaption className={styles.title}>Classifications that changed most</figcaption>
			<p className={styles.legend}>
				{equal
					? "Reports in A against reports in B."
					: "Reports per 100 days in A against B, since the periods differ in length."}{" "}
				Classifications with at least {CHANGE_MIN} reports in one of the periods.
			</p>
			{changes.length === 0 ? (
				<p className={styles.note}>
					{eligible === 0
						? `No classification has ${CHANGE_MIN} or more reports in either period.`
						: `None of the ${formatNumber(eligible)} classifications with ${CHANGE_MIN} or more reports changed between the periods.`}
				</p>
			) : (
				<>
					<p className={styles.ends} aria-hidden="true">
						<span>fewer in A</span>
						<span>more in A</span>
					</p>
					<ul className={styles.diverging}>
						{changes.map((c) => (
							<li key={`${c.group}-${c.classification}`} className={styles.change}>
								<span className={styles.name}>
									<span
										className={styles.mark}
										style={{ background: groupInfo(c.group).color }}
										aria-hidden="true"
									/>
									{c.classification || "No classification"}
								</span>
								<span className={styles.axis}>
									<span
										className={c.change > 0 ? styles.more : styles.fewer}
										style={{ "--size": Math.abs(c.change) / max } as CSSProperties}
										aria-hidden="true"
									/>
								</span>
								<span className={styles.value}>
									{c.change > 0 ? "More" : "Fewer"} in A: {changeWords(c, daysA, daysB)}
								</span>
							</li>
						))}
					</ul>
				</>
			)}
		</figure>
	);
}
