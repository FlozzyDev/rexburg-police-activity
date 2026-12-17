import { useId } from "react";
import { Link } from "react-router";
import type { OverviewResponse } from "../../../src/api/types";
import { throughLabel } from "../charts/scales";
import { Headline } from "../components/Headline";
import { Stamp } from "../components/Stamp";
import { useSharedName } from "../components/TransitionRouter";
import { formatMonth, formatNumber, MONTHS, reports } from "../lib/format";
import { monthWall, type WallTile } from "../lib/months";
import { monthBox, monthFigure, monthShared, sharedStyle } from "../lib/shared-elements";
import { partialMonths } from "../overview/steps";
import styles from "./MonthWall.module.css";

const STAMPS = { most: "Most reports", fewest: "Fewest reports" };
const STAMP_WORDS = {
	most: "the most in any whole month",
	fewest: "the fewest in any whole month",
};

function tileLabel(tile: WallTile): string {
	const parts = [`${formatMonth(tile.month)}: ${reports(tile.count)}`];
	if (tile.through) parts.push(`so far, ${throughLabel(tile.through)}`);
	if (tile.stamp) parts.push(STAMP_WORDS[tile.stamp]);
	return parts.join(", ");
}

function Tile({ tile }: { tile: WallTile }) {
	const shared = monthShared(tile.month);
	const box = useSharedName(monthBox(tile.month), shared);
	const figure = useSharedName(monthFigure(tile.month), shared);
	return (
		<Link
			to={`/months/${tile.month}`}
			className={tile.through ? `${styles.tile} ${styles.partial}` : styles.tile}
			style={sharedStyle(box, "box")}
			aria-label={tileLabel(tile)}
		>
			<span className={styles.name}>{MONTHS[Number(tile.month.slice(5)) - 1]}</span>
			<span className={styles.figure} style={sharedStyle(figure, "figure")}>
				{formatNumber(tile.count)}
			</span>
			<span className={styles.scale} aria-hidden="true">
				<span className={styles.bar} style={{ inlineSize: `${tile.scale * 100}%` }} />
			</span>
			{tile.through ? <span className={styles.note}>{throughLabel(tile.through)}</span> : null}
			{tile.stamp ? (
				<span className={styles.stamp}>
					<Stamp>{STAMPS[tile.stamp]}</Stamp>
				</span>
			) : null}
		</Link>
	);
}

function Unpublished({ year }: { year: string }) {
	const hatch = `hatch-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
	return (
		<section className={styles.unpublished} aria-label={`${year} not published`}>
			<svg className={styles.hatch} aria-hidden="true">
				<defs>
					<pattern
						id={hatch}
						width={6}
						height={6}
						patternUnits="userSpaceOnUse"
						patternTransform="rotate(45)"
					>
						<line x1={0} y1={0} x2={0} y2={6} />
					</pattern>
				</defs>
				<rect width="100%" height="100%" fill={`url(#${hatch})`} />
			</svg>
			<p className={styles.unpublishedText}>
				<span className={styles.unpublishedYear}>{year}</span> not published
			</p>
		</section>
	);
}

// Every month as a tile, oldest first under its year: the count, a bar against the largest month,
// the month under way marked to its last day, and the most and fewest whole months stamped.
export function MonthWall({ o }: { o: OverviewResponse }) {
	const wall = monthWall(o.byMonth, o.currentMonth, partialMonths(o));
	return (
		<div className={styles.wall}>
			{wall.map((y) =>
				y.published ? (
					<section key={y.year} className={styles.year} aria-labelledby={`year-${y.year}`}>
						<header className={styles.yearHead}>
							<Headline level={2} size="title" id={`year-${y.year}`}>
								{y.year}
							</Headline>
							<p className={styles.total}>
								{reports(y.total)}
								{y.through ? `, ${throughLabel(y.through)}` : null}
							</p>
						</header>
						<ol className={styles.tiles}>
							{y.tiles.map((tile) => (
								<li key={tile.month}>
									<Tile tile={tile} />
								</li>
							))}
						</ol>
					</section>
				) : (
					<Unpublished key={y.year} year={y.year} />
				),
			)}
		</div>
	);
}
