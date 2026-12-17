import { type ReactNode, useEffect, useMemo, useState } from "react";
import type { Filters, ReportRow } from "../../../src/api/types";
import { DataTable } from "../components/DataTable";
import { Ledger } from "../ledger/Ledger";
import { LedgerSummary } from "../ledger/LedgerSummary";
import type { LayoutSpec, Placed } from "../ledger/layouts";
import { type SummaryRow, summarise } from "../ledger/summary";
import { downloadName, type FileKind, saveReports } from "../lib/download";
import { formatNumber } from "../lib/format";
import styles from "./ExploreResults.module.css";

// The share of the window the marks may take; a phone's calendar may run taller and scroll.
const FIT = 0.7;
const PHONE = 640;
const PHONE_CALENDAR = 1.4;

const read = () => ({ width: window.innerWidth, height: window.innerHeight });

function useViewport() {
	const [size, setSize] = useState(read);
	useEffect(() => {
		const update = () => setSize(read());
		window.addEventListener("resize", update);
		return () => window.removeEventListener("resize", update);
	}, []);
	return size;
}

type Props = {
	rows: readonly ReportRow[];
	spec: LayoutSpec;
	controls?: ReactNode;
};

// The matching reports as marks, with their summary in words and as a table.
export function ExploreLedger({ rows, spec, controls }: Props) {
	const viewport = useViewport();
	const [placed, setPlaced] = useState<Placed | null>(null);
	const calendar = spec.name === "wall" || (spec.name === "split" && spec.inner === "wall");
	const maxHeight = Math.round(
		viewport.height * (viewport.width < PHONE && calendar ? PHONE_CALENDAR : FIT),
	);
	const summary = useMemo(
		() => summarise(rows, spec, placed ?? { marks: rows.length, thinned: 1, thinnedDays: 0 }),
		[rows, spec, placed],
	);
	return (
		<section className={styles.ledger} aria-label="The reports as marks">
			{controls}
			<Ledger reports={rows} layout={spec} maxHeight={maxHeight} onPlaced={setPlaced} />
			<LedgerSummary
				sentence={summary.sentence}
				table={
					<DataTable<SummaryRow>
						caption="The reports the marks stand for"
						columns={[
							{
								key: "label",
								label: spec.name === "split" ? "Period" : "Part",
								cell: (r) => r.label,
							},
							{
								key: "count",
								label: "Reports",
								numeric: true,
								cell: (r) => formatNumber(r.count),
							},
						]}
						rows={summary.rows}
						rowKey={(r) => r.label}
					/>
				}
			/>
		</section>
	);
}

type DownloadProps = {
	lead: string;
	period: Pick<Filters, "from" | "to">;
	rows: ReportRow[];
};

// The file is built when it is asked for.
export function Downloads({ lead, period, rows }: DownloadProps) {
	const save = (kind: FileKind) => saveReports(downloadName(period, kind), kind, rows);
	return (
		<p className={styles.downloads}>
			{lead}{" "}
			<button type="button" className={styles.textButton} onClick={() => save("csv")}>
				as CSV
			</button>{" "}
			or{" "}
			<button type="button" className={styles.textButton} onClick={() => save("json")}>
				as JSON
			</button>
			.
		</p>
	);
}
