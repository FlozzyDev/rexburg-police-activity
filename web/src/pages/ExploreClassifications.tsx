import { type KeyboardEvent, useRef, useState } from "react";
import type { ClassificationCount } from "../../../src/api/types";
import { Field } from "../components/Field";
import { formatNumber } from "../lib/format";
import { GROUPS } from "../lib/groups";
import styles from "./Explore.module.css";

// The API takes at most this many.
const MAX_CHOSEN = 20;

type Props = {
	chosen: string[];
	all: readonly ClassificationCount[];
	onChange: (chosen: string[]) => void;
};

function summaryLabel(chosen: readonly string[]): string {
	if (chosen.length === 0) return "Any";
	if (chosen.length === 1) return chosen[0] ?? "";
	return `${chosen.length} chosen`;
}

export function ExploreClassifications({ chosen, all, onChange }: Props) {
	const [find, setFind] = useState("");
	const details = useRef<HTMLDetailsElement>(null);
	const words = find.trim().toUpperCase();
	// An empty classification cannot be asked for: the API reads an empty value as "not set".
	const listed = all.filter((c) => c.classification !== "" && c.classification.includes(words));
	const full = chosen.length >= MAX_CHOSEN;

	const toggle = (classification: string) =>
		onChange(
			chosen.includes(classification)
				? chosen.filter((c) => c !== classification)
				: [...chosen, classification],
		);

	const close = (event: KeyboardEvent) => {
		if (event.key !== "Escape" || !details.current?.open) return;
		details.current.open = false;
		details.current.querySelector("summary")?.focus();
	};

	return (
		<details ref={details} className={styles.picker} onKeyDown={close}>
			<summary className={styles.pickerSummary}>
				<span className={styles.pickerLabel}>Classification</span>
				<span className={styles.pickerValue}>{summaryLabel(chosen)}</span>
			</summary>
			<div className={styles.panel}>
				<Field
					label="Find a classification"
					hint={full ? `At most ${MAX_CHOSEN} can be chosen.` : undefined}
				>
					{(control) => (
						<input
							{...control}
							type="search"
							value={find}
							onChange={(e) => setFind(e.target.value)}
						/>
					)}
				</Field>
				{listed.length === 0 ? (
					<p className={styles.note}>No classification has those letters.</p>
				) : null}
				{GROUPS.map((group) => {
					const items = listed.filter((c) => c.group === group.id);
					if (items.length === 0) return null;
					return (
						<fieldset key={group.id} className={styles.option}>
							<legend className={styles.keyed}>
								<span
									className={styles.mark}
									style={{ background: group.color }}
									aria-hidden="true"
								/>
								{group.name}
							</legend>
							{items.map((c) => {
								const on = chosen.includes(c.classification);
								return (
									<label key={c.classification} className={styles.check}>
										<input
											type="checkbox"
											checked={on}
											disabled={full && !on}
											onChange={() => toggle(c.classification)}
										/>
										<span>{c.classification}</span>
										<span className={styles.count}>{formatNumber(c.count)}</span>
									</label>
								);
							})}
						</fieldset>
					);
				})}
			</div>
		</details>
	);
}
