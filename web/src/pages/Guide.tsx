import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router";
import type { MetaResponse, StatusResponse } from "../../../src/api/types";
import { Band } from "../components/Band";
import { Button } from "../components/Button";
import { Field } from "../components/Field";
import { Headline } from "../components/Headline";
import { Notice } from "../components/Notice";
import { Page } from "../components/Page";
import { sharedName, useHoldTransition, useTransitionEnds } from "../components/TransitionRouter";
import { WhatItMeans } from "../components/WhatItMeans";
import { useApi } from "../lib/api";
import { useDataset, yearsBetween } from "../lib/dataset";
import { formatNumber, reports } from "../lib/format";
import { groupAnchor, METHOD } from "../lib/glossary";
import { guideGroups, sealShares, uncertainNames } from "../lib/guide";
import { groupBox, groupShared, sharedStyle } from "../lib/shared-elements";
import styles from "./Guide.module.css";

export function Guide() {
	const meta = useApi<MetaResponse>("/api/meta");
	useHoldTransition(meta.loading);
	return (
		<Page
			title="Field guide"
			description="What each classification in the Rexburg Police Department's daily activity reports usually is, in plain words, with typical reports."
			lead="What each of the department's classifications usually is, written from the reports filed under it."
		>
			{meta.error ? (
				<Notice kind="error" title="The field guide could not be loaded.">
					{meta.error.message}
				</Notice>
			) : meta.data ? (
				<Body meta={meta.data} />
			) : (
				<div className={styles.reserve} />
			)}
		</Page>
	);
}

function Body({ meta }: { meta: MetaResponse }) {
	const [find, setFind] = useState("");
	const status = useApi<StatusResponse>("/api/status");
	const uncertain = useMemo(() => uncertainNames(status.data), [status.data]);
	const years = useMemo(() => yearsBetween(meta.months, undefined, undefined), [meta.months]);
	const dataset = useDataset(years);
	const complete = dataset.loading.length === 0 && dataset.failed.length === 0;
	const allShares = useMemo(
		() =>
			complete
				? sealShares(
						dataset.reports.map((p) => p.report),
						meta,
					)
				: null,
		[complete, dataset.reports, meta],
	);
	const largest = Math.max(0, ...meta.classifications.map((c) => c.count));
	const groups = guideGroups(meta.classifications, find);
	const shown = groups.reduce((sum, g) => sum + g.classifications.length, 0);

	// The entries arrive after the page does, so the browser cannot find an anchor on its own.
	const { hash } = useLocation();
	const ends = useTransitionEnds();
	useEffect(() => {
		if (hash.length > 1)
			document
				.getElementById(decodeURIComponent(hash.slice(1)))
				?.scrollIntoView({ behavior: "instant" });
	}, [hash]);

	return (
		<>
			<div className={styles.top}>
				<div>
					<p className={styles.method}>{METHOD}</p>
					<div className={styles.find}>
						<Field label="Find a classification">
							{(control) => (
								<input
									{...control}
									type="search"
									value={find}
									onChange={(e) => setFind(e.target.value)}
								/>
							)}
						</Field>
						<p className={styles.status} aria-live="polite">
							{find.trim() === ""
								? `${meta.classifications.length} classifications.`
								: shown === 0
									? "No classification has those letters."
									: `${shown} of ${meta.classifications.length} classifications.`}
						</p>
					</div>
				</div>
				<nav aria-label="Groups" className={styles.index}>
					<ul>
						{groups
							.filter((g) => g.classifications.length > 0)
							.map(({ group: g, total }) => (
								<li key={g.id}>
									<a href={`#${groupAnchor(g.id)}`}>
										<span
											className={styles.mark}
											style={{ background: g.color }}
											aria-hidden="true"
										/>
										<span className={styles.indexName}>{g.name}</span>
										<span className={styles.indexCount}>{formatNumber(total)}</span>
									</a>
								</li>
							))}
					</ul>
				</nav>
			</div>
			{dataset.failed.length > 0 ? (
				<div className={styles.failed}>
					<Notice kind="error" title="The seals could not be drawn.">
						{dataset.failed.map((f) => (
							<p key={f.year}>
								The reports for {f.year} could not be loaded. {f.error.message}
							</p>
						))}
					</Notice>
					<Button onClick={dataset.retry}>Try again</Button>
				</div>
			) : null}
			{groups.map(({ group, total, classifications }) =>
				classifications.length === 0 ? null : (
					<section
						key={group.id}
						id={groupAnchor(group.id)}
						className={styles.group}
						aria-labelledby={`${groupAnchor(group.id)}-name`}
					>
						{/* The field alone, not its entries, is what the Overview's band becomes. */}
						<div
							style={sharedStyle(
								sharedName(ends, groupBox(group.id), groupShared(group.id)),
								"box",
							)}
						>
							<Band tone={group.id} halftone>
								<Headline level={2} size="section" id={`${groupAnchor(group.id)}-name`}>
									{group.name}
								</Headline>
								<p className={styles.description}>{group.description}</p>
								<p className={styles.figures}>
									{formatNumber(meta.classifications.filter((c) => c.group === group.id).length)}{" "}
									classifications, {reports(total)}
								</p>
							</Band>
						</div>
						<div className={styles.entries}>
							{classifications.map((c) => (
								<WhatItMeans
									key={c.classification}
									classification={c.classification}
									group={c.group}
									count={c.count}
									largest={largest}
									shares={allShares?.get(c.classification) ?? null}
									uncertain={uncertain.has(c.classification)}
								/>
							))}
						</div>
					</section>
				),
			)}
		</>
	);
}
