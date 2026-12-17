import { useRef, useState } from "react";
import type { ReportRow } from "../../../src/api/types";
import { Button } from "../components/Button";
import { Hang } from "../components/Hang";
import { dayAndMonth, formatNumber } from "../lib/format";
import { classificationName } from "../lib/glossary";
import { groupInfo } from "../lib/groups";
import { PAGE_SIZE } from "../lib/query";
import styles from "./MonthReports.module.css";

type Props = { reports: readonly ReportRow[] };

// The month's reports as ledger entries, in date order, a page at a time: the date hung in the
// margin, the classification beside its group's mark, the synopsis as published.
export function MonthReports({ reports }: Props) {
	const [page, setPage] = useState(0);
	const top = useRef<HTMLParagraphElement>(null);
	const pages = Math.max(1, Math.ceil(reports.length / PAGE_SIZE));
	const shown = reports.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
	const first = page * PAGE_SIZE + 1;
	const turn = (to: number) => {
		setPage(to);
		// Focus brings the top of the list into view as well.
		top.current?.focus();
	};
	if (reports.length === 0) return <p className={styles.status}>There are no reports to list.</p>;
	return (
		<div className={styles.reports}>
			<p ref={top} tabIndex={-1} className={styles.status} aria-live="polite">
				Reports {formatNumber(first)} to {formatNumber(first + shown.length - 1)} of{" "}
				{formatNumber(reports.length)}, in date order. Each synopsis is shown as the department
				published it.
			</p>
			<ol className={styles.entries}>
				{shown.map((r) => {
					const group = groupInfo(r.group);
					return (
						<li key={r.id} className={styles.entry}>
							<Hang label={dayAndMonth(r.date)}>
								<p className={styles.classification}>
									<span
										className={styles.mark}
										style={{ background: group.color }}
										aria-hidden="true"
									/>
									{classificationName(r.classification)}
									<span className="visually-hidden">, {group.name}</span>
								</p>
								<p className={styles.synopsis}>{r.synopsis || "No synopsis was published."}</p>
							</Hang>
						</li>
					);
				})}
			</ol>
			{pages > 1 ? (
				<nav className={styles.pager} aria-label="Pages of reports">
					<Button onClick={() => turn(page - 1)} disabled={page === 0}>
						Earlier reports
					</Button>
					<span className={styles.page}>
						Page {formatNumber(page + 1)} of {formatNumber(pages)}
					</span>
					<Button onClick={() => turn(page + 1)} disabled={page === pages - 1}>
						Later reports
					</Button>
				</nav>
			) : null}
		</div>
	);
}
