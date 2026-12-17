import type { CSSProperties } from "react";
import { Link } from "react-router";
import type { MetaResponse } from "../../../src/api/types";
import { Notice } from "../components/Notice";
import { chipStep } from "../lib/about";
import type { ApiState } from "../lib/api";
import { formatNumber, reports } from "../lib/format";
import { classificationName, guideLink } from "../lib/glossary";
import { guideGroups } from "../lib/guide";
import styles from "./AboutGroups.module.css";

const STEP = { 1: styles.small, 2: styles.medium, 3: styles.large };

// The seven groups as panels in their own colors, each classification a chip sized by its count.
export function AboutGroups({ state }: { state: ApiState<MetaResponse> }) {
	if (state.error) {
		return (
			<Notice kind="error" title="The groups could not be loaded.">
				{state.error.message}
			</Notice>
		);
	}
	if (!state.data) return <div className={styles.reserve} />;
	const all = state.data.classifications;
	const largest = Math.max(0, ...all.map((c) => c.count));
	return (
		<ul className={styles.panels}>
			{guideGroups(all, "").map(({ group, total, classifications }) => (
				<li
					key={group.id}
					className={styles.panel}
					style={
						{
							"--panel": `var(--field-${group.id})`,
							"--panel-ink": `var(--on-field-${group.id})`,
						} as CSSProperties
					}
				>
					<h3 className={styles.name}>{group.name}</h3>
					<p className={styles.figures}>
						{formatNumber(classifications.length)}{" "}
						{classifications.length === 1 ? "classification" : "classifications"}, {reports(total)}
					</p>
					<p className={styles.description}>{group.description}</p>
					<ul className={styles.chips} aria-label={`Classifications in ${group.name}`}>
						{classifications.map((c) => (
							<li key={c.classification}>
								<Link
									to={guideLink(c.classification)}
									className={`${styles.chip} ${STEP[chipStep(c.count, largest)]}`}
								>
									{classificationName(c.classification)}
									<span className={styles.count}>{formatNumber(c.count)}</span>
								</Link>
							</li>
						))}
					</ul>
				</li>
			))}
		</ul>
	);
}
