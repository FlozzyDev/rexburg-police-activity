// Calendar sums on "YYYY-MM-DD" strings in whole days, with no Date object: the reports carry no
// time zone, so a day is only ever a position in the calendar.

// Days since 1970-01-01 (Hinnant's days_from_civil).
export function dayNumber(date: string): number {
	const y0 = Number(date.slice(0, 4));
	const m = Number(date.slice(5, 7));
	const d = Number(date.slice(8, 10));
	const y = m <= 2 ? y0 - 1 : y0;
	const era = Math.floor(y / 400);
	const yoe = y - era * 400;
	const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
	const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
	return era * 146097 + doe - 719468;
}

// 0 is Sunday. 1970-01-01 was a Thursday.
export function weekdayOf(day: number): number {
	return (((day + 4) % 7) + 7) % 7;
}

export function pad2(n: number): string {
	return n < 10 ? `0${n}` : String(n);
}

// 28 to 31, for "YYYY-MM".
export function daysInMonth(month: string): number {
	const y = Number(month.slice(0, 4));
	const m = Number(month.slice(5, 7));
	const next = m === 12 ? `${y + 1}-01-01` : `${y}-${pad2(m + 1)}-01`;
	return dayNumber(next) - dayNumber(`${month}-01`);
}

// The date's month when the reports stop before that month ends, else null.
export function partialMonth(lastDate: string): string | null {
	return Number(lastDate.slice(8, 10)) < daysInMonth(lastDate.slice(0, 7))
		? lastDate.slice(0, 7)
		: null;
}
