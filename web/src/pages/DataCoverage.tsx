import { type CSSProperties, useId } from "react";
import type { MetaResponse, SourceFileStatus, StatusResponse } from "../../../src/api/types";
import { Notice } from "../components/Notice";
import type { ApiState } from "../lib/api";
import { type Coverage, type CoverageBar, coverageLayout, type Placed } from "../lib/coverage";
import { spanWords } from "../lib/explore";
import { formatNumber } from "../lib/format";
import { filesInDateOrder } from "../lib/sources";
import styles from "./DataCoverage.module.css";

const at = (p: { left: number; width?: number }) =>
	({
		"--left": `${p.left * 100}%`,
		"--width": p.width === undefined ? undefined : `${p.width * 100}%`,
	}) as CSSProperties;

const dates = (p: { from: string; to: string }) => spanWords(p.from, p.to);

function rowsText(f: SourceFileStatus): string {
	const rows =
		f.statedTotal === null
			? "rows not stated"
			: `${formatNumber(f.statedTotal)} ${f.statedTotal === 1 ? "row" : "rows"}`;
	if (f.status === "refused") return `${rows}, refused: nothing from it is stored`;
	const marked = f.markedDuplicates;
	if (marked === 0) return rows;
	return `${rows}, ${formatNumber(marked)} marked by the department as ${marked === 1 ? "a duplicate" : "duplicates"} or to be deleted, and set aside`;
}

// What the header asks for, said only where it differs from the dates the rows run between.
export function headerText(f: SourceFileStatus): string | null {
	if (f.from === null || f.to === null) return null;
	if (f.from === f.firstDate && f.to === f.lastDate) return null;
	return `file asks for ${dates({ from: f.from, to: f.to })}`;
}

const filesWord = (n: number) => (n === 2 ? "two files" : `${formatNumber(n)} files`);

export function overlapSentence(c: Coverage): string | null {
	if (c.overlaps.length === 0) return null;
	const runs = c.overlaps.map((o) => `${dates(o)} (${filesWord(o.files)})`).join("; ");
	return `More than one file holds reports dated ${runs}. For each month the newest file supplies the reports, so none is counted twice.`;
}

export function DataCoverage({
	meta,
	status,
}: {
	meta: ApiState<MetaResponse>;
	status: ApiState<StatusResponse>;
}) {
	if (status.error) {
		return (
			<Notice kind="error" title="The list of files could not be loaded.">
				{status.error.message}
			</Notice>
		);
	}
	if (!status.data || meta.loading) return <div className={styles.reserve} />;
	if (status.data.files.length === 0) {
		return <Notice kind="empty" title="No files have been read yet." />;
	}
	const m = meta.data;
	const range = m?.firstDate && m.lastDate ? { first: m.firstDate, last: m.lastDate } : null;
	const c = coverageLayout(status.data.files, m?.months ?? [], range);
	const overlaps = c ? overlapSentence(c) : null;
	// Straight from the status, so a file is listed even when nothing can be placed on a line.
	const undated = filesInDateOrder(status.data.files.filter((f) => !f.firstDate || !f.lastDate));

	return (
		<figure className={styles.coverage}>
			{c ? (
				<>
					<figcaption className={styles.caption}>
						{formatNumber(c.bars.length)} files, oldest first, across the reports from{" "}
						{dates(c.span)}. Each bar runs from a file's first report to its last.
						{m && c.unpublished.length > 0
							? ` The hatched band is ${c.unpublished.map(dates).join(" and ")}, for which no reports have been published.`
							: ""}
					</figcaption>
					<Timeline c={c} unpublished={m ? c.unpublished : []} />
				</>
			) : null}
			{overlaps ? <p className={styles.note}>{overlaps}</p> : null}
			{undated.length > 0 ? (
				<ul className={styles.undated}>
					{undated.map((f) => (
						<li key={f.url}>
							<a href={f.url}>{f.label}</a>: dates of its reports not known
							{f.from && f.to ? `, file asks for ${dates({ from: f.from, to: f.to })}` : ""},{" "}
							{rowsText(f)}
						</li>
					))}
				</ul>
			) : null}
		</figure>
	);
}

// Labels sit in their own column beside the tracks from a tablet up, on a line above each track
// on a phone; the year scale and the bands are drawn in the track column only.
function Timeline({ c, unpublished }: { c: Coverage; unpublished: Placed[] }) {
	return (
		<div className={styles.chart}>
			<div className={styles.head} aria-hidden="true">
				<div className={styles.axis}>
					{c.years.map((y) => (
						<span key={y.year} className={styles.year} style={at(y)}>
							{y.year}
						</span>
					))}
				</div>
				<div className={styles.keys}>
					{unpublished.map((u) => (
						<span key={u.from} className={styles.key} style={at(u)}>
							not published
						</span>
					))}
					{c.overlaps.map((o) => (
						<span key={o.from} className={styles.key} style={at(o)}>
							{filesWord(o.files)}
						</span>
					))}
				</div>
			</div>
			<ol className={styles.rows}>
				{c.bars.map((b) => (
					<Row key={b.file.url} bar={b} c={c} unpublished={unpublished} />
				))}
			</ol>
		</div>
	);
}

function Row({ bar, c, unpublished }: { bar: CoverageBar; c: Coverage; unpublished: Placed[] }) {
	const header = headerText(bar.file);
	return (
		<li className={styles.row}>
			<p className={styles.label}>
				<a href={bar.file.url}>{bar.file.label}</a>
				<span className={styles.detail}>
					reports dated {dates(bar)} · {rowsText(bar.file)}
				</span>
				{header ? <span className={styles.header}>{header}</span> : null}
			</p>
			<div className={styles.track} aria-hidden="true">
				{c.overlaps.map((o) => (
					<span key={o.from} className={styles.overlap} style={at(o)} data-overlap="" />
				))}
				{unpublished.map((u) => (
					<Hatched key={u.from} band={u} />
				))}
				<span
					className={bar.file.status === "refused" ? `${styles.bar} ${styles.refused}` : styles.bar}
					style={at(bar)}
					data-bar=""
				/>
			</div>
		</li>
	);
}

function Hatched({ band }: { band: Placed }) {
	const id = `hatch-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
	return (
		<span className={styles.unpublished} style={at(band)} data-unpublished="">
			<svg className={styles.hatchSvg} aria-hidden="true">
				<defs>
					<pattern
						id={id}
						className={styles.hatch}
						width={6}
						height={6}
						patternUnits="userSpaceOnUse"
						patternTransform="rotate(45)"
					>
						<line x1={0} y1={0} x2={0} y2={6} />
					</pattern>
				</defs>
				<rect width="100%" height="100%" fill={`url(#${id})`} />
			</svg>
		</span>
	);
}
