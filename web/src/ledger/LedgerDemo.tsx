import { useEffect, useMemo, useState } from "react";
import type { MetaResponse, ReportRow } from "../../../src/api/types";
import type { GroupId } from "../../../src/ingest/groups";
import { useApi } from "../lib/api";
import { useDataset } from "../lib/dataset";
import { formatDate, formatNumber } from "../lib/format";
import { GROUPS } from "../lib/groups";
import { RaiseStage } from "../raise/RaiseStage";
import { Ledger } from "./Ledger";
import styles from "./LedgerDemo.module.css";
import { LedgerSummary } from "./LedgerSummary";
import type { Inner, LayoutName, LayoutSpec, Placed } from "./layouts";
import { markLine, summarise } from "./summary";

const SIMPLE: Record<Exclude<LayoutName, "split">, LayoutSpec> = {
	wall: { name: "wall" },
	weekdays: { name: "weekdays" },
	months: { name: "months" },
	groups: { name: "groups" },
};
const NAMES: { name: LayoutName; label: string }[] = [
	{ name: "wall", label: "Calendar" },
	{ name: "weekdays", label: "Weekdays" },
	{ name: "months", label: "Months" },
	{ name: "groups", label: "Groups" },
	{ name: "split", label: "Two years" },
];
const NO_REPORTS: ReportRow[] = [];

const NARROW = 640;
const FIT = 0.8;
const TALL = 2;

const viewportSize = () => ({ width: window.innerWidth, height: window.innerHeight });

function useViewport() {
	const [size, setSize] = useState(viewportSize);
	useEffect(() => {
		const update = () => setSize(viewportSize());
		window.addEventListener("resize", update);
		return () => window.removeEventListener("resize", update);
	}, []);
	return size;
}

function yearPeriod(year: string) {
	return { label: year, includes: (r: ReportRow) => r.date.startsWith(year) };
}

// The style guide's proof of the marks: the real reports in every arrangement.
export function LedgerDemo() {
	const meta = useApi<MetaResponse>("/api/meta");
	const years = useMemo(
		() => [...new Set((meta.data?.months ?? []).map((m) => m.month.slice(0, 4)))].sort(),
		[meta.data],
	);
	const dataset = useDataset(years);
	const done = years.length > 0 && dataset.loading.length === 0 && dataset.failed.length === 0;
	const reports = useMemo(
		() => (done ? dataset.reports.map((p) => p.report) : NO_REPORTS),
		[done, dataset.reports],
	);

	const [name, setName] = useState<LayoutName>("wall");
	const [inner, setInner] = useState<Inner>("wall");
	const [group, setGroup] = useState<GroupId | null>(null);
	const [ink, setInk] = useState(false);
	const [placed, setPlaced] = useState<Placed | null>(null);
	const [picked, setPicked] = useState<ReportRow | null>(null);

	const first = years[0];
	const last = years.at(-1);
	const spec = useMemo<LayoutSpec>(() => {
		if (name !== "split") return SIMPLE[name];
		return { name: "split", inner, a: yearPeriod(first ?? ""), b: yearPeriod(last ?? "") };
	}, [name, inner, first, last]);
	const viewport = useViewport();
	// A phone gives the calendar the height it needs (the page scrolls) rather than thinning it.
	const calendar = name === "wall" || (name === "split" && inner === "wall");
	const maxHeight = Math.round(
		viewport.height * (viewport.width < NARROW && calendar ? TALL : FIT),
	);
	const highlight = useMemo(
		() => (group ? (r: ReportRow) => r.group === group : undefined),
		[group],
	);
	const summary = useMemo(
		() => summarise(reports, spec, placed ?? { marks: reports.length, thinned: 1, thinnedDays: 0 }),
		[reports, spec, placed],
	);

	return (
		<section className={styles.demo} aria-labelledby="ledger-demo">
			<h2 id="ledger-demo">The ledger</h2>
			<p className={styles.note}>
				Every report the department published. {placed ? markLine(reports, spec, placed) : ""}
			</p>
			<fieldset className={styles.controls}>
				<legend className={styles.legend}>Arrangement</legend>
				{NAMES.map((n) => (
					<button
						key={n.name}
						type="button"
						className={styles.control}
						aria-pressed={name === n.name}
						onClick={() => setName(n.name)}
					>
						{n.label}
					</button>
				))}
				{name === "split" ? (
					<button
						type="button"
						className={styles.control}
						onClick={() => setInner(inner === "wall" ? "months" : "wall")}
					>
						{inner === "wall" ? "As months" : "As calendars"}
					</button>
				) : null}
			</fieldset>
			<fieldset className={styles.controls}>
				<legend className={styles.legend}>Highlight a group</legend>
				{GROUPS.map((g) => (
					<button
						key={g.id}
						type="button"
						className={styles.control}
						aria-pressed={group === g.id}
						onClick={() => setGroup(group === g.id ? null : g.id)}
					>
						<span className={styles.mark} style={{ background: g.color }} aria-hidden="true" />
						{g.name}
					</button>
				))}
				<button
					type="button"
					className={styles.control}
					aria-pressed={ink}
					onClick={() => setInk(!ink)}
				>
					Ink only
				</button>
			</fieldset>
			<div className={styles.stage}>
				{done ? (
					<RaiseStage reports={reports} placed={placed} calendar={name === "wall"}>
						<Ledger
							maxHeight={maxHeight}
							reports={reports}
							layout={spec}
							colour={ink ? "ink" : "group"}
							highlight={highlight}
							onPick={setPicked}
							onPlaced={setPlaced}
						/>
					</RaiseStage>
				) : (
					<p className={styles.note}>
						{dataset.failed.length > 0
							? "The reports could not be loaded."
							: "Loading the reports."}
					</p>
				)}
			</div>
			<LedgerSummary
				sentence={summary.sentence}
				table={
					<table className={styles.table}>
						<thead>
							<tr>
								<th scope="col">{name === "split" ? "Period" : "Part"}</th>
								<th scope="col">Reports</th>
							</tr>
						</thead>
						<tbody>
							{summary.rows.map((r) => (
								<tr key={r.label}>
									<td>{r.label}</td>
									<td>{formatNumber(r.count)}</td>
								</tr>
							))}
						</tbody>
					</table>
				}
			/>
			<p className={styles.note} aria-live="polite">
				{picked
					? `Pinned: ${formatDate(picked.date)}, ${picked.classification || "no classification"}.`
					: ""}
			</p>
		</section>
	);
}
