import { Link } from "react-router";
import type { ClassificationCount } from "../../../src/api/types";
import { formatNumber } from "../lib/format";
import { classificationName, glossaryEntry, guideLink, NO_SUMMARY } from "../lib/glossary";
import { Seal } from "../seals/SealFigure";
import type { Shares } from "../seals/seal";
import styles from "./MonthClassifications.module.css";

type Props = {
	top: readonly ClassificationCount[];
	// Every classification over all the reports, which sets each seal's size.
	all: readonly ClassificationCount[];
	// Each classification's month and weekday shares; null while the reports load.
	shares: ReadonlyMap<string, Shares> | null;
};

// The month's most frequent classifications, each with the seal drawn from all its reports and
// what it usually is, linking to its entry in the Field guide.
export function MonthClassifications({ top, all, shares }: Props) {
	const largest = Math.max(0, ...all.map((c) => c.count));
	return (
		<ol className={styles.list}>
			{top.map((c) => {
				const overall = all.find((a) => a.classification === c.classification)?.count ?? c.count;
				return (
					<li key={c.classification} className={styles.item}>
						<div className={styles.seal}>
							<Seal
								group={c.group}
								count={overall}
								largest={largest}
								shares={shares?.get(c.classification) ?? null}
							/>
						</div>
						<div className={styles.text}>
							<p className={styles.name}>
								<Link to={guideLink(c.classification)}>{classificationName(c.classification)}</Link>
								<span className={styles.count}>{formatNumber(c.count)}</span>
							</p>
							<p className={styles.summary}>
								{glossaryEntry(c.classification)?.summary ?? NO_SUMMARY}
							</p>
						</div>
					</li>
				);
			})}
		</ol>
	);
}
