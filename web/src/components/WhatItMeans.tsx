import { Link } from "react-router";
import { reports } from "../lib/format";
import { classificationName, glossaryEntry, guideAnchor, NO_SUMMARY } from "../lib/glossary";
import { Seal } from "../seals/SealFigure";
import type { Shares } from "../seals/seal";
import styles from "./WhatItMeans.module.css";

type Props = {
	classification: string;
	group: string;
	count: number;
	// The count of the largest classification, which sets the scale of every seal.
	largest: number;
	shares: Shares | null;
	// A name the department has newly added that may have a synopsis's first words on it.
	uncertain?: boolean;
};

export function exploreClassificationLink(classification: string): string {
	return `/explore?${new URLSearchParams({ classification })}`;
}

// What is said of a classification with no summary written for it.
export function noSummary(count: number, uncertain: boolean): string {
	if (!uncertain) return NO_SUMMARY;
	return count === 1
		? "Seen once in a new report; the name may be incomplete."
		: `Seen in ${reports(count)} from new files; the name may be incomplete.`;
}

// What a classification usually is: its seal, its name as published, how many reports it has,
// the plain summary, typical reports and a link to them.
export function WhatItMeans({
	classification,
	group,
	count,
	largest,
	shares,
	uncertain = false,
}: Props) {
	const entry = glossaryEntry(classification);
	const name = classificationName(classification);
	return (
		<article id={guideAnchor(classification)} className={styles.entry} aria-label={name}>
			<div className={styles.seal}>
				<Seal group={group} count={count} largest={largest} shares={shares} />
			</div>
			<div className={styles.text}>
				<h3 className={styles.name}>{name}</h3>
				<p className={styles.count}>{reports(count)}</p>
				<p className={styles.summary}>{entry?.summary ?? noSummary(count, uncertain)}</p>
				{entry && entry.typical.length > 0 ? (
					<>
						<p className={styles.label}>Typical reports</p>
						<ul className={styles.typical}>
							{entry.typical.map((t) => (
								<li key={t}>{t}</li>
							))}
						</ul>
					</>
				) : null}
				{entry?.note ? <p className={styles.note}>{entry.note}</p> : null}
				{classification !== "" ? (
					<p className={styles.link}>
						<Link to={exploreClassificationLink(classification)}>
							Read the {reports(count)} in Explore
						</Link>
					</p>
				) : null}
			</div>
		</article>
	);
}
