import { lastDay } from "../../../src/api/filters";
import type { Filters, MonthCount } from "../../../src/api/types";
import { dayNumber, daysInMonth, pad2 } from "../ledger/dates";
import { type DataRange, twelveMonthsTo } from "./explore";
import { formatMonth, MONTHS } from "./format";

// A period is two dates, both included.
export type Period = { from: string; to: string };

// The other way from dayNumber (Hinnant's civil_from_days).
export function dateOfDay(day: number): string {
	const z = day + 719468;
	const era = Math.floor(z / 146097);
	const doe = z - era * 146097;
	const yoe = Math.floor(
		(doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365,
	);
	const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
	const mp = Math.floor((5 * doy + 2) / 153);
	const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
	const m = mp < 10 ? mp + 3 : mp - 9;
	const y = yoe + era * 400 + (m <= 2 ? 1 : 0);
	return `${y}-${pad2(m)}-${pad2(d)}`;
}

export function addDays(date: string, n: number): string {
	return dateOfDay(dayNumber(date) + n);
}

// The same day n months on, or the month's last day when it is shorter.
export function addMonths(date: string, n: number): string {
	const index = Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1 + n;
	const month = `${Math.floor(index / 12)}-${pad2((index % 12) + 1)}`;
	return `${month}-${pad2(Math.min(Number(date.slice(8)), daysInMonth(month)))}`;
}

export function dayCount(period: Period): number {
	return dayNumber(period.to) - dayNumber(period.from) + 1;
}

export function clampDate(date: string, min: string, max: string): string {
	return date < min ? min : date > max ? max : date;
}

// The years that have reports, oldest first.
export function publishedYears(months: readonly MonthCount[]): string[] {
	return [...new Set(months.map((m) => m.month.slice(0, 4)))].sort();
}

const short = (date: string) =>
	`${Number(date.slice(8))} ${(MONTHS[Number(date.slice(5, 7)) - 1] ?? "").slice(0, 3)}`;

// The dates on a preset chip, short so the presets fit one row: "17 Sep to 15 Dec 2026".
export function chipSpan(from: string, to: string): string {
	const year = to.slice(0, 4);
	if (from.slice(0, 7) === to.slice(0, 7))
		return `${Number(from.slice(8))} to ${short(to)} ${year}`;
	if (from.slice(0, 4) === year) return `${short(from)} to ${short(to)} ${year}`;
	return `${short(from)} ${from.slice(0, 4)} to ${short(to)} ${year}`;
}

export type Preset = { id: string; label: string; dates?: string; from?: string; to?: string };

// "All" is written as the first date alone and the latest twelve months as no dates at all (the
// default); every other preset names both ends, so a shared address keeps its meaning.
export function periodPresets(range: DataRange, months: readonly MonthCount[]): Preset[] {
	const { first, last } = range;
	const back = (days: number, label: string): Preset => {
		const from = clampDate(addDays(last, 1 - days), first, last);
		return { id: `${days}d`, label, dates: chipSpan(from, last), from, to: last };
	};
	const twelve = twelveMonthsTo(last);
	const monthStart = clampDate(`${last.slice(0, 7)}-01`, first, last);
	return [
		{ id: "all", label: "All", dates: chipSpan(first, last), from: first },
		...publishedYears(months).map((y) => ({
			id: y,
			label: y,
			from: `${y}-01-01`,
			to: `${y}-12-31`,
		})),
		{ id: "12m", label: "Last 12 months", dates: chipSpan(twelve, last), from: twelve },
		back(90, "Last 90 days"),
		back(30, "Last 30 days"),
		{
			id: "month",
			label: "This month so far",
			dates: chipSpan(monthStart, last),
			from: monthStart,
			to: last,
		},
	];
}

export function chosenPreset(presets: readonly Preset[], filters: Filters): string | null {
	return presets.find((p) => p.from === filters.from && p.to === filters.to)?.id ?? null;
}

export type MonthPreset = {
	id: string;
	label: string;
	name: string;
	from: string;
	to: string;
	published: boolean;
};

// The twelve months of a year, each its own period; a month with no reports stays in the row.
export function monthPresets(year: string, months: readonly MonthCount[]): MonthPreset[] {
	const have = new Set(months.map((m) => m.month));
	return MONTHS.map((name, i) => {
		const month = `${year}-${pad2(i + 1)}`;
		return {
			id: month,
			label: name.slice(0, 3),
			name: formatMonth(month),
			from: `${month}-01`,
			to: lastDay(month),
			published: have.has(month),
		};
	});
}

// The year whose months are offered: one with reports that the chosen dates lie inside.
export function openYear(filters: Filters, years: readonly string[]): string | null {
	const { from, to } = filters;
	if (!from || !to || from.slice(0, 4) !== to.slice(0, 4)) return null;
	const year = from.slice(0, 4);
	return years.includes(year) ? year : null;
}
