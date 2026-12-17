import { type ReactNode, useId, useState } from "react";
import { Button } from "../components/Button";
import { type Column, DataTable } from "../components/DataTable";
import { Notice } from "../components/Notice";
import { usePrinting } from "../lib/printing";
import styles from "./ChartFrame.module.css";

export type FrameText = {
	title: string;
	subtitle?: string;
	source: string;
	// Shown in place of the chart when there is nothing to draw.
	empty?: string;
};

export type TableView<Row> = {
	columns: Column<Row>[];
	rows: Row[];
	rowKey: (row: Row) => string;
};

type Props<Row> = FrameText & {
	table: TableView<Row>;
	notes?: (string | null)[];
	children: ReactNode;
};

export function ChartFrame<Row>({
	title,
	subtitle,
	source,
	empty,
	table,
	notes = [],
	children,
}: Props<Row>) {
	const [chosen, setAsTable] = useState(false);
	const printing = usePrinting();
	const asTable = chosen || printing;
	const body = useId();
	const isEmpty = table.rows.length === 0;
	const lines = notes.filter((n): n is string => n !== null);

	return (
		<figure className={styles.frame}>
			<figcaption className={styles.caption}>
				<h3 className={styles.title}>{title}</h3>
				{subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}
			</figcaption>
			<div id={body} className={styles.body}>
				{isEmpty ? (
					<Notice kind="empty" title={empty ?? "There are no reports to show for this period."} />
				) : asTable ? (
					<DataTable caption={title} {...table} />
				) : (
					children
				)}
			</div>
			<div className={styles.foot}>
				<div className={styles.notes}>
					{lines.map((line) => (
						<p key={line}>{line}</p>
					))}
					<p className={styles.source}>{source}</p>
				</div>
				{isEmpty ? null : (
					<Button aria-controls={body} onClick={() => setAsTable((now) => !now)}>
						{chosen ? "Show as chart" : "Show as table"}
					</Button>
				)}
			</div>
		</figure>
	);
}
