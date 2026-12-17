import { formatMonth, formatNumber } from "../lib/format";
import type { TrendPoint } from "./figures";
import styles from "./Trend.module.css";

const short = (month: string) => formatMonth(month).slice(0, 3);

// Twelve thin columns in the field's text colour, one a month; the month under way is hollow.
export function Trend({ points, name }: { points: TrendPoint[]; name: string }) {
	const top = Math.max(1, ...points.map((p) => p.count));
	const first = points[0];
	const last = points.at(-1);
	if (!first || !last) return null;
	const words = points
		.map((p) => `${formatMonth(p.month)}${p.partial ? " so far" : ""}, ${formatNumber(p.count)}`)
		.join("; ");
	return (
		<figure className={styles.trend}>
			<div className={styles.bars} role="img" aria-label={`${name} reports each month: ${words}.`}>
				{points.map((p) => (
					<span
						key={p.month}
						className={p.partial ? `${styles.bar} ${styles.partial}` : styles.bar}
						style={{ height: `${(100 * p.count) / top}%` }}
					/>
				))}
			</div>
			<figcaption className={styles.axis}>
				<span>{`${short(first.month)} ${first.month.slice(0, 4)}`}</span>
				<span>{`${short(last.month)} ${last.month.slice(0, 4)}${last.partial ? ", so far" : ""}`}</span>
			</figcaption>
		</figure>
	);
}
