import { type FormEvent, useEffect, useRef, useState } from "react";
import type { MetaResponse } from "../../../src/api/types";
import { Button } from "../components/Button";
import { Chip } from "../components/Chip";
import { Field } from "../components/Field";
import type { DataRange } from "../lib/explore";
import type { View } from "../lib/filters-url";
import { GROUPS } from "../lib/groups";
import { ExploreClassifications } from "./ExploreClassifications";
import styles from "./ExploreFilters.module.css";

const SEARCH_PAUSE_MS = 300;

type Props = {
	view: View;
	meta: MetaResponse | null;
	onChange: (next: (now: View) => View, replace?: boolean) => void;
	onClear?: () => void;
};

export function ExploreFilters({ view, meta, onChange, onClear }: Props) {
	const { filters } = view;
	const q = filters.q ?? "";
	const [text, setText] = useState(q);

	const setFilters = (patch: Partial<View["filters"]>, replace = false) =>
		onChange((now) => ({ ...now, filters: { ...now.filters, ...patch }, page: 1 }), replace);

	const applyText = (value: string, replace: boolean) =>
		onChange((now) => {
			const next = value.trim() || undefined;
			if (next === now.filters.q) return now;
			return { ...now, filters: { ...now.filters, q: next }, page: 1 };
		}, replace);

	// The address changed from elsewhere (clear, back, a link): the box follows it.
	useEffect(() => {
		setText((now) => (now.trim() === q ? now : q));
	}, [q]);

	// Only a change of the typed text starts the pause; the ref keeps the effect from restarting on
	// every render.
	const pending = useRef(applyText);
	pending.current = applyText;
	useEffect(() => {
		const timer = setTimeout(() => pending.current(text, true), SEARCH_PAUSE_MS);
		return () => clearTimeout(timer);
	}, [text]);

	const submit = (event: FormEvent) => {
		event.preventDefault();
		applyText(text, false);
	};

	return (
		<form className={styles.filters} aria-label="Filter the reports" onSubmit={submit}>
			<fieldset className={styles.groups}>
				<legend className={styles.legend}>Groups</legend>
				<div className={styles.chips}>
					{GROUPS.map((g) => {
						const on = filters.groups.includes(g.id);
						return (
							<Chip
								key={g.id}
								group={g.id}
								pressed={on}
								onToggle={() =>
									setFilters({
										groups: on
											? filters.groups.filter((id) => id !== g.id)
											: GROUPS.map((x) => x.id).filter(
													(id) => id === g.id || filters.groups.includes(id),
												),
									})
								}
							>
								{g.name}
							</Chip>
						);
					})}
				</div>
			</fieldset>

			<div className={styles.row}>
				<ExploreClassifications
					chosen={filters.classifications}
					all={meta?.classifications ?? []}
					onChange={(classifications) => setFilters({ classifications })}
				/>
				<Field label="Words in the synopsis" hint="Press Enter, or pause, to search">
					{(control) => (
						<input
							{...control}
							type="search"
							maxLength={100}
							value={text}
							onChange={(e) => setText(e.target.value)}
						/>
					)}
				</Field>
				{onClear ? (
					<div className={styles.clear}>
						<Button onClick={onClear}>Clear filters</Button>
					</div>
				) : null}
			</div>
		</form>
	);
}

type DatesProps = {
	filters: View["filters"];
	range: DataRange;
	onChange: (patch: { from?: string; to?: string }) => void;
};

// The two dates, for typing; they follow the timeline and the presets.
export function ExploreDates({ filters, range, onChange }: DatesProps) {
	return (
		<fieldset className={styles.dates}>
			<legend className={styles.legend}>Dates</legend>
			<div className={styles.row}>
				<Field label="From">
					{(control) => (
						<input
							{...control}
							type="date"
							min={range.first}
							max={filters.to ?? range.last}
							value={filters.from ?? ""}
							onChange={(e) => onChange({ from: e.target.value || undefined })}
						/>
					)}
				</Field>
				<Field label="To">
					{(control) => (
						<input
							{...control}
							type="date"
							min={filters.from ?? range.first}
							max={range.last}
							value={filters.to ?? range.last}
							onChange={(e) => onChange({ to: e.target.value || undefined })}
						/>
					)}
				</Field>
			</div>
		</fieldset>
	);
}
