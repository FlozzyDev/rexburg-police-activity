import { type ReactNode, useId, useState } from "react";
import { Button } from "../components/Button";
import styles from "./LedgerSummary.module.css";

type Props = {
	sentence: string;
	chart?: ReactNode;
	table?: ReactNode;
};

// The words for what the marks show, with the same figures as a chart or a table on request.
export function LedgerSummary({ sentence, chart, table }: Props) {
	const [open, setOpen] = useState<"chart" | "table" | null>(null);
	const id = useId();
	const toggle = (view: "chart" | "table") => setOpen((now) => (now === view ? null : view));
	return (
		<div className={styles.summary}>
			<p className={styles.sentence}>{sentence}</p>
			{chart || table ? (
				<div className={styles.views}>
					{chart ? (
						<Button
							aria-expanded={open === "chart"}
							aria-controls={id}
							onClick={() => toggle("chart")}
						>
							Show as chart
						</Button>
					) : null}
					{table ? (
						<Button
							aria-expanded={open === "table"}
							aria-controls={id}
							onClick={() => toggle("table")}
						>
							Show as table
						</Button>
					) : null}
				</div>
			) : null}
			<div id={id}>{open === "chart" ? chart : open === "table" ? table : null}</div>
		</div>
	);
}
