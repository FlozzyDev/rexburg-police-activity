import { Button } from "../components/Button";
import chip from "../components/Chip.module.css";
import { Field } from "../components/Field";
import type { CompareOption } from "../lib/compare";
import type { DataRange } from "../lib/explore";
import { spanWords } from "../lib/explore";
import type { Period } from "../lib/periods";
import styles from "./ExploreFilters.module.css";

type Props = {
	range: DataRange;
	options: CompareOption[];
	start: CompareOption | null;
	b: Period | undefined;
	onChange: (b: Period | undefined) => void;
};

const same = (x: Period, y: Period) => x.from === y.from && x.to === y.to;

// The second period: off, or on with its own presets and dates.
export function ExplorePeriodB({ range, options, start, b, onChange }: Props) {
	if (!b) {
		return (
			<div className={styles.compare}>
				<Button disabled={!start} onClick={() => start && onChange(start.period)}>
					Compare with another period
				</Button>
				{start ? null : (
					<p className={styles.hint}>There is no other period with reports to compare with.</p>
				)}
			</div>
		);
	}
	const reasons = options.filter((o) => o.reason);
	return (
		<section className={styles.compare} aria-labelledby="explore-period-b">
			<h2 id="explore-period-b" className={styles.legend}>
				Compare with period B
			</h2>
			<div className={styles.chips}>
				{options.map((o) => (
					<button
						key={o.id}
						type="button"
						className={`${chip.chip} ${styles.month}`}
						aria-pressed={same(o.period, b)}
						disabled={o.reason !== null}
						title={o.reason ?? undefined}
						onClick={() => onChange(o.period)}
					>
						<span className={styles.chipText}>
							{o.label}
							<span className={styles.chipDates}>{spanWords(o.period.from, o.period.to)}</span>
						</span>
					</button>
				))}
			</div>
			{reasons.map((o) => (
				<p key={o.id} className={styles.hint}>
					{o.label}: {o.reason}
				</p>
			))}
			<div className={styles.row}>
				<Field label="B from">
					{(control) => (
						<input
							{...control}
							type="date"
							min={range.first}
							max={b.to}
							value={b.from}
							onChange={(e) => e.target.value && onChange({ ...b, from: e.target.value })}
						/>
					)}
				</Field>
				<Field label="B to">
					{(control) => (
						<input
							{...control}
							type="date"
							min={b.from}
							max={range.last}
							value={b.to}
							onChange={(e) => e.target.value && onChange({ ...b, to: e.target.value })}
						/>
					)}
				</Field>
				<div className={styles.clear}>
					<Button onClick={() => onChange(undefined)}>Stop comparing</Button>
				</div>
			</div>
		</section>
	);
}
