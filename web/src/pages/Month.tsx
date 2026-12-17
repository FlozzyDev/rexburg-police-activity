import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { isMonth } from "../../../src/api/filters";
import type {
	ClassificationChange,
	MetaResponse,
	MonthResponse,
	OverviewResponse,
} from "../../../src/api/types";
import { ShareBar } from "../charts/ShareBar";
import { throughLabel } from "../charts/scales";
import { Band } from "../components/Band";
import { BigFigure } from "../components/BigFigure";
import { Button } from "../components/Button";
import { type Column, DataTable } from "../components/DataTable";
import { LinkButton } from "../components/LinkButton";
import { Notice } from "../components/Notice";
import { Page } from "../components/Page";
import { PageMeta } from "../components/PageMeta";
import { Rule } from "../components/Rule";
import { Section } from "../components/Section";
import { useHoldTransition, useSharedName } from "../components/TransitionRouter";
import { useApi } from "../lib/api";
import { type Dataset, useDataset, yearsBetween } from "../lib/dataset";
import { formatMonth, formatNumber, reports } from "../lib/format";
import { groupInfo } from "../lib/groups";
import { sealShares } from "../lib/guide";
import { groupCounts, reportsOf } from "../lib/month-page";
import {
	busiestDaySentence,
	changesNote,
	groupChanges,
	monthLabel,
	monthLead,
	periodHeading,
} from "../lib/month-sentences";
import { exploreLink, neighbours } from "../lib/months";
import { monthBox, monthFigure, monthShared, sharedStyle } from "../lib/shared-elements";
import styles from "./Month.module.css";
import { MonthCalendar } from "./MonthCalendar";
import { MonthClassifications } from "./MonthClassifications";
import { MonthReports } from "./MonthReports";
import { MonthWall } from "./MonthWall";

const SOURCE = "Source: Rexburg Police Department daily activity reports.";

// U+2212 so a negative difference lines up with a positive one.
function signed(n: number): string {
	if (n === 0) return "0";
	return `${n > 0 ? "+" : "−"}${formatNumber(Math.abs(n))}`;
}

function changeColumns(
	month: string,
	before: string,
	throughDay: number | null,
): Column<ClassificationChange>[] {
	const sameYear = month.slice(0, 4) === before.slice(0, 4);
	return [
		{
			key: "classification",
			label: "Classification",
			cell: (r) => r.classification || "No classification",
		},
		{
			key: "previous",
			label: periodHeading(before, month, throughDay),
			numeric: true,
			cell: (r) => formatNumber(r.previous),
		},
		{
			key: "count",
			label: sameYear ? monthLabel(month, month) : formatMonth(month),
			numeric: true,
			cell: (r) => formatNumber(r.count),
		},
		{ key: "change", label: "Change", numeric: true, cell: (r) => signed(r.change) },
	];
}

function Changes({ m }: { m: MonthResponse }) {
	const before = m.previousMonth;
	if (!before) return null;
	const rows = [...before.rises, ...before.falls];
	const missing = [
		before.rises.length === 0 ? "No classification rose." : null,
		before.falls.length === 0 ? "No classification fell." : null,
	].filter((line) => line !== null);
	return (
		<div className={styles.changes}>
			{rows.length > 0 ? (
				<DataTable
					caption="The largest rises, then the largest falls"
					columns={changeColumns(m.month, before.month, before.throughDay)}
					rows={rows}
					rowKey={(r) => r.classification}
				/>
			) : null}
			{missing.length > 0 ? <p className={styles.prose}>{missing.join(" ")}</p> : null}
		</div>
	);
}

// Mounted when the figure is first shown: a figure grown out of the wall's tile is already
// written, so it does not count up again.
function HeroFigure({ m }: { m: MonthResponse }) {
	const name = useSharedName(monthFigure(m.month), monthShared(m.month));
	const [grown] = useState(name !== undefined);
	return (
		<div className={styles.figure}>
			<span className={styles.figureValue} style={sharedStyle(name, "figure")}>
				<BigFigure value={m.total} size="display" count={!grown} />
			</span>
			<p className={styles.figureLabel}>
				{m.partial
					? `reports so far, ${throughLabel(m.through)}`
					: `reports in ${formatMonth(m.month)}`}
			</p>
		</div>
	);
}

// What a month page holds, for its description.
const monthDescription = (month: string) =>
	`The reports the Rexburg Police Department published for ${formatMonth(month)}: the total, what changed from the month before, and each day's reports.`;

function Hero({ month, m }: { month: string; m: MonthResponse | null }) {
	const box = useSharedName(monthBox(month), monthShared(month));
	const [name, year] = formatMonth(month).split(" ");
	return (
		<header className={styles.hero}>
			<PageMeta title={formatMonth(month)} description={monthDescription(month)} />
			<Rule weight={4} />
			<div className={styles.heroTop}>
				<h1 className={styles.headline} style={sharedStyle(box, "box")}>
					<span>{name}</span> <span>{year}</span>
				</h1>
				{m ? <HeroFigure m={m} /> : null}
			</div>
			{m ? <p className={styles.lead}>{monthLead(m).join(" ")}</p> : null}
		</header>
	);
}

// A control that uses the arrows itself, or a box (a wide table's region) they scroll sideways.
function takesArrows(target: Element): boolean {
	if (
		target.closest("input, textarea, select, [contenteditable], [role='slider'], [role='region']")
	)
		return true;
	const page = target === document.body || target === document.documentElement;
	return !page && target.scrollWidth > target.clientWidth;
}

// Left and right arrows step to the months on either side, unless the key is meant for a control.
function useMonthKeys(previous: string | null, next: string | null) {
	const navigate = useNavigate();
	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
			const target = e.target instanceof Element ? e.target : null;
			if (target && takesArrows(target)) return;
			const to = e.key === "ArrowLeft" ? previous : e.key === "ArrowRight" ? next : null;
			if (!to) return;
			e.preventDefault();
			navigate(`/months/${to}`);
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [previous, next, navigate]);
}

function Failed({ data }: { data: Dataset }) {
	return (
		<div className={styles.failed}>
			<Notice kind="error" title="The reports could not be loaded.">
				{data.failed.map((f) => (
					<p key={f.year}>{f.error.message}</p>
				))}
			</Notice>
			<Button onClick={data.retry}>Try again</Button>
		</div>
	);
}

function Review({ m, meta }: { m: MonthResponse; meta: MetaResponse | null }) {
	const name = formatMonth(m.month);
	const before = m.previousMonth;
	const near = meta ? neighbours(meta.months, m.month) : { previous: null, next: null };
	useMonthKeys(near.previous, near.next);

	const years = [...new Set([m.month, before?.month ?? m.month].map((x) => x.slice(0, 4)))];
	const own = useDataset(years);
	const all = useDataset(meta ? yearsBetween(meta.months, undefined, undefined) : []);
	const ready = own.loading.length === 0 && own.failed.length === 0;
	const everything = meta !== null && all.loading.length === 0 && all.failed.length === 0;
	const rows = useMemo(() => (ready ? own.reports.map((p) => p.report) : null), [ready, own]);
	const monthReports = useMemo(() => (rows ? reportsOf(rows, m.month) : null), [rows, m.month]);
	const changes = useMemo(() => {
		const counts =
			rows && before ? groupCounts(reportsOf(rows, before.month, before.throughDay)) : null;
		return groupChanges(m, counts);
	}, [rows, before, m]);
	const shares = useMemo(
		() =>
			everything && meta
				? sealShares(
						all.reports.map((p) => p.report),
						meta,
					)
				: null,
		[everything, all, meta],
	);
	const partial = m.partial ? throughLabel(m.through) : undefined;

	return (
		<article className={styles.page}>
			<Hero month={m.month} m={m} />
			<Section heading="Day by day" note={busiestDaySentence(m.byDay)}>
				{own.failed.length > 0 ? <Failed data={own} /> : null}
				<MonthCalendar
					month={m.month}
					through={m.through}
					partial={m.partial}
					byDay={m.byDay}
					monthReports={monthReports}
					source={SOURCE}
				/>
			</Section>
			<Band tone="surface">
				<div className={styles.groups}>
					<Section heading="By group">
						<ShareBar
							title={`Reports in ${name} by group`}
							subtitle={partial}
							source={SOURCE}
							parts={m.byGroup}
						/>
						<ul className={styles.groupChanges}>
							{changes.map((g) => (
								<li key={g.group}>
									<span
										className={styles.mark}
										style={{ background: groupInfo(g.group).color }}
										aria-hidden="true"
									/>
									<span className={styles.groupName}>{groupInfo(g.group).name}</span>
									<span>
										{reports(g.count)}
										{g.change ? `, ${g.change}` : ""}.
									</span>
								</li>
							))}
						</ul>
					</Section>
				</div>
			</Band>
			<Section
				heading="Most frequent"
				note="Each seal is drawn from all of a classification's reports; the figure is this month's."
			>
				<MonthClassifications
					top={m.topClassifications}
					all={meta?.classifications ?? m.topClassifications}
					shares={shares}
				/>
			</Section>
			<Section heading="What changed" note={changesNote(m)}>
				<Changes m={m} />
			</Section>
			<Section heading={`The reports of ${name}`}>
				{monthReports ? (
					<MonthReports reports={monthReports} />
				) : own.failed.length > 0 ? null : (
					<p className={styles.prose}>Loading the reports.</p>
				)}
			</Section>
			<nav className={styles.nav} aria-label="Months">
				{near.previous ? (
					<Link to={`/months/${near.previous}`} className={styles.step}>
						<span aria-hidden="true">←</span>
						<span className="visually-hidden">Previous month:</span> {formatMonth(near.previous)}
					</Link>
				) : (
					<span />
				)}
				<Link to="/months">All months</Link>
				<LinkButton to={exploreLink(m.month)} primary>
					See these reports in Explore
				</LinkButton>
				{near.next ? (
					<Link to={`/months/${near.next}`} className={styles.step}>
						<span className="visually-hidden">Next month:</span> {formatMonth(near.next)}{" "}
						<span aria-hidden="true">→</span>
					</Link>
				) : null}
			</nav>
		</article>
	);
}

function NoMonth({ month }: { month: string }) {
	const overview = useApi<OverviewResponse>("/api/overview");
	const name = formatMonth(month);
	const none = `There are no reports for ${name}.`;
	return (
		<Page
			title={name}
			description={monthDescription(month)}
			lead={overview.data ? `${none} These months have reports.` : none}
		>
			{/* Held a screen tall, as the month's own page was while it was asked for. */}
			<div className={styles.reserve}>{overview.data ? <MonthWall o={overview.data} /> : null}</div>
			{overview.error ? <Notice kind="error" title={overview.error.message} /> : null}
		</Page>
	);
}

function MonthPage({ month }: { month: string }) {
	const review = useApi<MonthResponse>(`/api/months/${month}`);
	const meta = useApi<MetaResponse>("/api/meta");
	useHoldTransition(review.loading);

	if (review.data) return <Review m={review.data} meta={meta.data} />;
	if (review.error?.status === 404) return <NoMonth month={month} />;
	return (
		<article className={styles.page}>
			<Hero month={month} m={null} />
			{review.error ? (
				<Notice kind="error" title={review.error.message} />
			) : (
				<div className={styles.reserve} />
			)}
		</article>
	);
}

export function Month() {
	const { month = "" } = useParams();
	if (!isMonth(month)) {
		return (
			<Page
				title="Page not found"
				lead={
					<>
						There is no month at this address. Every month the department has published is listed on
						the <Link to="/months">months page</Link>.
					</>
				}
			/>
		);
	}
	return <MonthPage key={month} month={month} />;
}
