import { useMemo } from "react";
import { Link } from "react-router";
import type { MetaResponse, OverviewResponse, ReportRow } from "../../../src/api/types";
import { Hang } from "../components/Hang";
import { Headline } from "../components/Headline";
import { Notice } from "../components/Notice";
import { PageMeta, SITE } from "../components/PageMeta";
import { ShellStrip } from "../components/Shell";
import { useHoldTransition } from "../components/TransitionRouter";
import { type ApiError, useApi } from "../lib/api";
import { useDataset } from "../lib/dataset";
import { formatMonth } from "../lib/format";
import { reviewSentence } from "../lib/sentences";
import { groupBands } from "../overview/figures";
import { GroupBands } from "../overview/GroupBands";
import { Hero } from "../overview/Hero";
import { Introduction, type ReportsState } from "../overview/Introduction";
import { introSteps, soFarStrip } from "../overview/steps";
import { useMonth } from "../overview/useMonth";
import styles from "./Overview.module.css";

const AFTER_INTRO = "groups";

export function Overview() {
	const { data, error, loading } = useApi<OverviewResponse>("/api/overview");
	useHoldTransition(loading);
	return (
		<article className={styles.page}>
			<PageMeta title={SITE} />
			{data ? <Body o={data} /> : null}
			{error ? <OverviewError error={error} /> : null}
			{!data && !error ? <div className={styles.reserve} /> : null}
		</article>
	);
}

function OverviewError({ error }: { error: ApiError }) {
	return (
		<div className={styles.failed}>
			<Headline level={1} size="title">
				{SITE}
			</Headline>
			{error.status === 404 ? (
				<Notice kind="empty" title="There are no reports yet.">
					The figures appear here once the first report has been read.
				</Notice>
			) : (
				<Notice kind="error" title="The overview could not be loaded.">
					{error.message}
				</Notice>
			)}
		</div>
	);
}

function useReports(o: OverviewResponse): ReportsState {
	const years = useMemo(
		() => [...new Set(o.byMonth.filter((m) => m.count !== null).map((m) => m.month.slice(0, 4)))],
		[o],
	);
	const dataset = useDataset(years);
	const ready = dataset.loading.length === 0 && dataset.failed.length === 0;
	const reports = useMemo<readonly ReportRow[] | null>(
		() => (ready ? dataset.reports.map((p) => p.report) : null),
		[ready, dataset.reports],
	);
	if (dataset.failed.length > 0) return { status: "failed", retry: dataset.retry };
	return reports ? { status: "ready", reports } : { status: "loading" };
}

function Body({ o }: { o: OverviewResponse }) {
	const meta = useApi<MetaResponse>("/api/meta");
	const { month: current, settled } = useMonth(o.currentMonth?.month);
	const { month: latest } = useMonth(o.latestMonth?.month);
	const data = useReports(o);
	const reports = data.status === "ready" ? data.reports : null;
	const groups = useMemo(
		() => meta.data?.groups.map((g) => ({ group: g.id, count: g.count })) ?? null,
		[meta.data],
	);
	const steps = useMemo(() => introSteps(o, groups, current), [o, groups, current]);
	const bands = useMemo(() => groupBands(o, meta.data, reports), [o, meta.data, reports]);
	const strip = soFarStrip(o, current);

	// The strip under the header is written whole or not at all, so the page below it never moves
	// when the month's comparison arrives.
	if (!settled) return <div className={styles.reserve} />;
	return (
		<>
			{strip.length > 0 ? (
				<ShellStrip>
					<p className={styles.strip}>
						{strip.map((part) => (
							<span key={part}>{part}</span>
						))}
					</p>
				</ShellStrip>
			) : null}
			<Hero o={o} reports={reports} />
			<Introduction
				steps={steps}
				o={o}
				groups={groups}
				month={current}
				data={data}
				after={AFTER_INTRO}
			/>
			<GroupBands id={AFTER_INTRO} bands={bands} failed={data.status === "failed"} />
			<section className={styles.closing} aria-labelledby="closing-heading">
				<Headline level={2} size="section" id="closing-heading">
					Reading the site
				</Headline>
				<div className={styles.lines}>
					<Hang label={<Link to="/explore">Explore</Link>}>
						<p>Every report, by date, group, classification or the words of its synopsis.</p>
					</Hang>
					<Hang label={<Link to="/months">Months</Link>}>
						<p>Each month on its own page, with what changed from the month before.</p>
					</Hang>
					<Hang label={<Link to="/about">About</Link>}>
						<p>How the reports are read, and what they cannot tell you.</p>
					</Hang>
				</div>
				{o.latestMonth ? (
					<p className={styles.review}>
						{latest ? `${reviewSentence(latest)} ` : null}
						<Link to={`/months/${o.latestMonth.month}`}>
							Read the {formatMonth(o.latestMonth.month)} review
						</Link>
						.
					</p>
				) : null}
			</section>
		</>
	);
}
