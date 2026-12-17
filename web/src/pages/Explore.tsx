import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import type { MetaResponse, ReportRow } from "../../../src/api/types";
import { Button } from "../components/Button";
import { Headline } from "../components/Headline";
import { Notice } from "../components/Notice";
import { PageMeta } from "../components/PageMeta";
import { Rule } from "../components/Rule";
import { useApi } from "../lib/api";
import {
	type Covered,
	compareOptions,
	covered,
	periodName,
	periodPhrase,
	startingOption,
	unavailable,
} from "../lib/compare";
import { useDataset, yearsBetween } from "../lib/dataset";
import {
	type DataRange,
	EXPLORE_DESCRIPTION,
	loadingLine,
	spanProblem,
	withDefaultSpan,
	withoutDefaultSpan,
} from "../lib/explore";
import {
	filterQuery,
	hasFilters,
	NO_FILTERS,
	parseView,
	unreadParts,
	type View,
	viewQuery,
} from "../lib/filters-url";
import {
	chosenPreset,
	monthPresets,
	openYear,
	type Period,
	periodPresets,
	publishedYears,
} from "../lib/periods";
import { filterReports, pageOf } from "../lib/query";
import styles from "./Explore.module.css";
import { ExploreBrush } from "./ExploreBrush";
import { CompareAnswer, CompareBody, type Side } from "./ExploreCompare";
import { ExploreDates, ExploreFilters } from "./ExploreFilters";
import { ExplorePeriodB } from "./ExplorePeriodB";
import { ExplorePresets } from "./ExplorePresets";
import { ExploreRecords } from "./ExploreRecords";
import { type LayoutChoice, SingleAnswer, SingleBody } from "./ExploreResults";
import { useAllYears } from "./useAllYears";

// The address follows a dragged period after this pause; the figures follow at once.
const ADDRESS_PAUSE_MS = 250;

// `address` is the view as the address writes it, without the default dates. `b` is period B's.
type Result = {
	view: View;
	address: View;
	urlView: View;
	a: Covered | null;
	rows: ReportRow[];
	list: ReportRow[];
	b: ReportRow[] | null;
};

const withPeriod = (view: View, p: Period | null): View =>
	p ? { ...view, filters: { ...view.filters, from: p.from, to: p.to } } : view;

export function Explore() {
	const [params, setParams] = useSearchParams();
	const latest = useRef(params);
	latest.current = params;
	const meta = useApi<MetaResponse>("/api/meta");
	const range: DataRange | null =
		meta.data?.firstDate && meta.data.lastDate
			? { first: meta.data.firstDate, last: meta.data.lastDate }
			: null;
	const months = meta.data?.months;
	const published = useMemo(() => publishedYears(months ?? []), [months]);

	// A period being dragged on the timeline, ahead of the address.
	const [draft, setDraft] = useState<Period | null>(null);
	const draftRef = useRef(draft);
	draftRef.current = draft;
	const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	useEffect(() => () => clearTimeout(timer.current), []);

	// An address with no dates means the latest twelve months.
	const shownBy = (address: View): View =>
		range ? { ...address, filters: withDefaultSpan(address.filters, range) } : address;
	const address = parseView(params);
	const urlView = shownBy(address);
	const view = withPeriod(urlView, draft);
	const { filters } = view;
	const problem = spanProblem(filters);

	// Built from the address as it is when the change runs, so a search that lands after a
	// click cannot undo the click; a period still being dragged is written with it.
	const change = (next: (now: View) => View, replace = false) => {
		const now = withPeriod(shownBy(parseView(latest.current)), draftRef.current);
		const after = next(now);
		// Nothing asked for (a search pause with the same words) leaves a drag in progress alone.
		if (after === now) return;
		clearTimeout(timer.current);
		const written = range ? { ...after, filters: withoutDefaultSpan(after.filters, range) } : after;
		const query = viewQuery(written);
		if (query !== viewQuery(parseView(latest.current))) setParams(query, { replace });
		if (draftRef.current) {
			draftRef.current = null;
			setDraft(null);
		}
	};
	// One drag, or one run of key presses on a handle, is one step in the history: its first
	// address write pushes, later ones replace. A pointer drag writes once, when it lets go.
	const gesture = useRef({ pointer: false, written: false });
	const writeDraft = () => {
		const replace = gesture.current.written;
		gesture.current.written = true;
		change((now) => ({ ...now, page: 1 }), replace);
	};
	const brushStart = (pointer: boolean) => {
		gesture.current = { pointer, written: false };
	};
	const brushRelease = () => {
		gesture.current.pointer = false;
		if (draftRef.current) writeDraft();
	};
	const brushTo = (p: Period) => {
		draftRef.current = p;
		setDraft(p);
		clearTimeout(timer.current);
		if (!gesture.current.pointer) timer.current = setTimeout(writeDraft, ADDRESS_PAUSE_MS);
	};
	const setDates = (patch: { from?: string; to?: string }) =>
		change((now) => ({ ...now, filters: { ...now.filters, ...patch }, page: 1 }));
	const pick = (from: string | undefined, to: string | undefined) =>
		change((now) => ({ ...now, filters: { ...now.filters, from, to }, page: 1 }));
	const setB = (b: Period | undefined) => change((now) => ({ ...now, compare: b, page: 1 }));
	// Clearing starts the filter bar afresh, which also drops words typed but not yet searched.
	const [clears, setClears] = useState(0);
	const clear = () => {
		setClears((n) => n + 1);
		change((now) => ({ ...now, filters: NO_FILTERS, compare: undefined, page: 1 }));
	};

	const a: Period | null =
		range && !problem ? { from: filters.from ?? range.first, to: filters.to ?? range.last } : null;
	const aCovered = a && range ? covered(a, range, published) : null;
	// Period A as the address has it, for the marks and breakdowns, which wait for the address.
	const urlA: Period | null =
		range && !spanProblem(urlView.filters)
			? { from: urlView.filters.from ?? range.first, to: urlView.filters.to ?? range.last }
			: null;
	const urlACovered = urlA && range ? covered(urlA, range, published) : null;
	const b = view.compare;
	const bCovered = b && range ? covered(b, range, published) : null;
	const options = aCovered && range ? compareOptions(aCovered, range, published) : [];
	const start = range ? startingOption(options, range, published) : null;

	const classification =
		filters.classifications.length === 1 ? (filters.classifications[0] ?? null) : null;
	const years =
		meta.data && !problem
			? [
					...new Set([
						...yearsBetween(meta.data.months, filters.from, filters.to),
						...(b ? yearsBetween(meta.data.months, b.from, b.to) : []),
						// A classification's seal is drawn from all of its reports.
						...(classification !== null ? published : []),
					]),
				].sort()
			: [];
	const dataset = useDataset(years);
	const complete = range !== null && dataset.loading.length === 0 && dataset.failed.length === 0;

	const key = filterQuery(filters);
	const urlKey = filterQuery(urlView.filters);
	const bKey = b ? `${b.from}:${b.to}` : "";
	// biome-ignore lint/correctness/useExhaustiveDependencies: filters are compared by their query, not by identity.
	const rows = useMemo(
		() => (complete ? filterReports(dataset.reports, filters) : null),
		[complete, dataset.reports, key],
	);
	// The list of reports waits for the address, so a drag does not rebuild it on every move.
	// biome-ignore lint/correctness/useExhaustiveDependencies: as above.
	const list = useMemo(
		() => (complete ? filterReports(dataset.reports, urlView.filters) : null),
		[complete, dataset.reports, urlKey],
	);
	// Period B does not move with a drag of A, so it is read from the address.
	// biome-ignore lint/correctness/useExhaustiveDependencies: as above.
	const rowsB = useMemo(
		() => (complete && b ? filterReports(dataset.reports, { ...urlView.filters, ...b }) : null),
		[complete, dataset.reports, urlKey, bKey],
	);
	// While another year loads, the last results stay on screen, dimmed, described by their own view.
	const last = useRef<Result | null>(null);
	const now: Result | null =
		rows && list ? { view, address, urlView, a: urlACovered, rows, list, b: rowsB } : null;
	if (now) last.current = now;
	const shown = now ?? last.current;
	const stale = (rows === null || list === null) && shown !== null;

	const { weeks, monthColumns, seal } = useAllYears(meta.data, range, published, classification);

	const presets = range && months ? periodPresets(range, months) : [];
	const year = openYear(filters, published);
	const monthRow = year && months ? monthPresets(year, months) : null;
	const chosen =
		chosenPreset(presets, filters) ??
		monthRow?.find((m) => m.from === filters.from && m.to === filters.to)?.id ??
		null;
	const unread = unreadParts(params);
	const body = useDeferredValue(shown);
	const [layout, setLayout] = useState<LayoutChoice>("wall");

	const answer = (() => {
		if (meta.error)
			return (
				<Notice kind="error" title="These reports could not be shown.">
					<p>{meta.error.message}</p>
				</Notice>
			);
		if (problem)
			return (
				<Notice kind="error" title="These reports could not be shown.">
					<p>{problem}</p>
				</Notice>
			);
		if (dataset.failed.length > 0)
			return (
				<div className={styles.empty}>
					<Notice kind="error" title="These reports could not be shown.">
						{dataset.failed.map((f) => (
							<p key={f.year}>
								The reports for {f.year} could not be loaded. {f.error.message}
							</p>
						))}
					</Notice>
					<Button onClick={dataset.retry}>Try again</Button>
				</div>
			);
		if (!shown || !range || !meta.data) return <Skeleton />;
		if (empty(shown))
			return (
				<div className={styles.empty}>
					<Notice kind="empty" title="No reports match these filters.">
						<p>Try a wider date range, fewer groups or other words.</p>
					</Notice>
					{hasFilters(address.filters) ? <Button onClick={clear}>Clear filters</Button> : null}
				</div>
			);
		return shown.b && aCovered && bCovered ? (
			<CompareAnswer a={side(aCovered, shown.rows)} b={side(bCovered, shown.b)} />
		) : (
			<SingleAnswer
				rows={shown.rows}
				filters={shown.view.filters}
				range={range}
				seal={classification !== null ? seal : null}
			/>
		);
	})();
	const showBody =
		body &&
		range &&
		meta.data &&
		!meta.error &&
		!problem &&
		dataset.failed.length === 0 &&
		body.list.length + (body.b?.length ?? 0) > 0;

	return (
		<article className={styles.page}>
			<PageMeta title="Explore the reports" description={EXPLORE_DESCRIPTION} />
			<header className={styles.head}>
				<Rule weight={4} draw />
				<Headline level={1} size="display" wipe>
					Explore the reports
				</Headline>
				<p className={styles.lead}>
					Choose a period on the timeline, then narrow it by group, classification or the words in
					the synopsis, or compare it with another period.
				</p>
			</header>

			{unread.length > 0 ? (
				<Notice kind="empty" title="Part of this address could not be read and was left out.">
					<p>Not read: {unread.join(", ")}.</p>
				</Notice>
			) : null}

			<section className={styles.instrument} aria-label="The period">
				{range && months ? (
					<>
						<ExplorePresets
							year={year}
							presets={presets}
							chosen={chosen}
							months={monthRow}
							onPick={pick}
						/>
						{a ? (
							<ExploreBrush
								range={range}
								weeks={weeks}
								months={monthColumns}
								selection={a}
								compare={b}
								onChange={brushTo}
								onStart={brushStart}
								onRelease={brushRelease}
							/>
						) : null}
						<ExploreDates filters={filters} range={range} onChange={setDates} />
					</>
				) : (
					<Skeleton />
				)}
				{dataset.loading.length > 0 ? (
					<p className={styles.note}>{loadingLine(dataset.loading)}</p>
				) : null}
				<div
					className={stale ? `${styles.answer} ${styles.stale}` : styles.answer}
					aria-busy={stale}
				>
					{answer}
				</div>
			</section>

			<section className={styles.controls} aria-label="Narrow or compare">
				<ExploreFilters
					key={clears}
					view={view}
					meta={meta.data}
					onChange={change}
					onClear={hasFilters(address.filters) || b ? clear : undefined}
				/>
				{range && aCovered ? (
					<ExplorePeriodB range={range} options={options} start={start} b={b} onChange={setB} />
				) : null}
				{range && b && !bCovered ? (
					<Notice kind="empty" title="Period B has no reports to compare.">
						<p>{unavailable(b, range, published)}</p>
					</Notice>
				) : null}
			</section>

			{showBody && body && range && meta.data ? (
				<div
					className={stale ? `${styles.results} ${styles.stale}` : styles.results}
					aria-busy={stale}
				>
					{body.b && body.a && bCovered ? (
						<CompareBody a={side(body.a, body.list)} b={side(bCovered, body.b)} />
					) : (
						<SingleBody
							rows={body.list}
							filters={body.urlView.filters}
							range={range}
							meta={meta.data}
							layout={layout}
							onLayout={setLayout}
						/>
					)}
					{body.list.length > 0 ? (
						<ExploreRecords
							view={urlView}
							shown={body.address}
							data={pageOf(body.list, body.address.sort, body.address.page)}
							onChange={change}
						/>
					) : null}
				</div>
			) : null}
		</article>
	);
}

const empty = (r: Result) => r.rows.length === 0 && !(r.b && r.b.length > 0);

function side(c: Covered, rows: ReportRow[]): Side {
	return { name: periodName(c), phrase: periodPhrase(c), rows, covered: c };
}

function Skeleton() {
	return (
		<div className={styles.skeleton} aria-hidden="true">
			{["a", "b", "c", "d", "e", "f"].map((k) => (
				<span key={k} />
			))}
		</div>
	);
}
