import chip from "../components/Chip.module.css";
import type { MonthPreset, Preset } from "../lib/periods";
import styles from "./ExploreFilters.module.css";

type Props = {
	year: string | null;
	presets: readonly Preset[];
	chosen: string | null;
	months: readonly MonthPreset[] | null;
	onPick: (from: string | undefined, to: string | undefined) => void;
};

const isYear = (p: Preset) => /^\d{4}$/.test(p.id);

// Every year and the spans counted back from the last report, as one row; a chosen year opens
// its months below.
export function ExplorePresets({ year, presets, chosen, months, onPick }: Props) {
	return (
		<div className={styles.presets}>
			<fieldset className={`${styles.chips} ${styles.presetRow}`}>
				<legend className={styles.hidden}>Periods</legend>
				{presets.map((p) => (
					<button
						key={p.id}
						type="button"
						className={`${chip.chip} ${styles.preset} ${isYear(p) ? styles.year : ""}`}
						aria-pressed={chosen === p.id}
						onClick={() => onPick(p.from, p.to)}
					>
						<span className={styles.chipText}>
							{p.label}
							{p.dates ? <span className={styles.chipDates}>{p.dates}</span> : null}
						</span>
					</button>
				))}
			</fieldset>
			{months ? (
				<fieldset className={styles.chips}>
					<legend className={styles.hidden}>Months of {year}</legend>
					{months.map((m) => (
						<button
							key={m.id}
							type="button"
							className={`${chip.chip} ${styles.month}`}
							aria-pressed={chosen === m.id}
							aria-label={m.published ? m.name : `${m.name}, not published`}
							title={m.published ? undefined : "not published"}
							disabled={!m.published}
							onClick={() => onPick(m.from, m.to)}
						>
							{m.label}
						</button>
					))}
				</fieldset>
			) : null}
		</div>
	);
}
