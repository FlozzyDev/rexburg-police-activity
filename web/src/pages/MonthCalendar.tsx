import type { DayCount, ReportRow } from "../../../src/api/types";
import type { TableView } from "../charts/ChartFrame";
import { ChartFrame } from "../charts/ChartFrame";
import { WEEKDAYS } from "../charts/items";
import { throughLabel } from "../charts/scales";
import { Stamp } from "../components/Stamp";
import { dayAndMonth, formatDate, formatMonth, formatNumber, reports } from "../lib/format";
import { groupInfo } from "../lib/groups";
import { type CalendarDay, monthCalendar } from "../lib/month-page";
import styles from "./MonthCalendar.module.css";

type Props = {
	month: string;
	through: string;
	partial: boolean;
	byDay: readonly DayCount[];
	// The month's reports; null while they load, when each day's squares are drawn in ink.
	monthReports: readonly ReportRow[] | null;
	source: string;
};

type Row = { date: string; count: number };

function table(rows: Row[]): TableView<Row> {
	return {
		rows,
		rowKey: (r) => r.date,
		columns: [
			{ key: "date", label: "Day", cell: (r) => formatDate(r.date) },
			{ key: "count", label: "Reports", numeric: true, cell: (r) => formatNumber(r.count) },
		],
	};
}

type DayProps = {
	day: CalendarDay;
	count: number;
	busiest: boolean;
	// The column the 1st falls in; every later day follows on.
	column?: number;
};

function Day({ day, count, busiest, column }: DayProps) {
	const label = day.published
		? `${dayAndMonth(day.date)}: ${reports(count)}${busiest ? ", the most on any day" : ""}`
		: `${dayAndMonth(day.date)}: not yet published`;
	const colours =
		day.groups.length === count
			? day.groups.map((g) => groupInfo(g).color)
			: Array<string>(count).fill("var(--color-ink)");
	return (
		<li
			className={[styles.day, day.published ? "" : styles.later, busiest ? styles.busiest : ""]
				.join(" ")
				.trim()}
			style={column ? { gridColumnStart: column } : undefined}
			aria-label={label}
		>
			<span className={styles.number} aria-hidden="true">
				{day.day}
			</span>
			{busiest ? (
				<span className={styles.stamp} aria-hidden="true">
					<Stamp>Most</Stamp>
				</span>
			) : null}
			<span className={styles.units} aria-hidden="true">
				{colours.map((colour, i) => (
					// biome-ignore lint/suspicious/noArrayIndexKey: the squares of a day never reorder.
					<span key={i} data-unit="" className={styles.unit} style={{ background: colour }} />
				))}
			</span>
		</li>
	);
}

// The days of the month as a calendar, one square per report in its group's colour, the busiest
// day (every day of a tie) stamped. Days after the last report of a month under way stay empty.
export function MonthCalendar({ month, through, partial, byDay, monthReports, source }: Props) {
	const { offset, days } = monthCalendar(month, through, monthReports ?? []);
	const counts = new Map(byDay.map((d) => [d.date, d.count]));
	const most = Math.max(0, ...byDay.map((d) => d.count));
	const rows = days
		.filter((d) => d.published)
		.map((d) => ({ date: d.date, count: counts.get(d.date) ?? 0 }));
	return (
		<ChartFrame
			title={`Reports each day of ${formatMonth(month)}`}
			subtitle={partial ? throughLabel(through) : undefined}
			source={source}
			table={table(rows)}
			notes={[
				monthReports
					? "One square for each report, in the color of its group."
					: "One square for each report.",
			]}
		>
			<div className={styles.calendar}>
				<ol className={styles.weekdays} aria-hidden="true">
					{WEEKDAYS.map((name) => (
						<li key={name}>{name.slice(0, 3)}</li>
					))}
				</ol>
				<ol className={styles.days} aria-label={`The days of ${formatMonth(month)}`}>
					{days.map((day, i) => {
						const count = counts.get(day.date) ?? 0;
						return (
							<Day
								key={day.date}
								day={day}
								count={count}
								busiest={most > 0 && count === most}
								column={i === 0 ? offset + 1 : undefined}
							/>
						);
					})}
				</ol>
			</div>
		</ChartFrame>
	);
}
