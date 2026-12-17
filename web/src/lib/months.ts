import { lastDay } from "../../../src/api/filters";
import type { MonthCount } from "../../../src/api/types";

// Calendar steps on "YYYY-MM" strings, without Date: there is no time zone in the data.
export function monthBefore(month: string): string {
	const year = Number(month.slice(0, 4));
	const mm = Number(month.slice(5, 7));
	return mm === 1 ? `${year - 1}-12` : `${year}-${String(mm - 1).padStart(2, "0")}`;
}

export function yearBefore(month: string): string {
	return `${Number(month.slice(0, 4)) - 1}${month.slice(4)}`;
}

export type WallTile = {
	month: string;
	count: number;
	// The last day reported, for the month still under way; null for every other month.
	through: string | null;
	// The most and the fewest reports in a month the data covers whole; every month of a tie.
	stamp: "most" | "fewest" | null;
	// The count against the largest month on the wall, 0 to 1.
	scale: number;
};

export type WallYear =
	| { year: string; published: true; total: number; through: string | null; tiles: WallTile[] }
	| { year: string; published: false };

// Every year from the first to the last, oldest first, and each published month in it, so the
// wall reads in the order of time. A year with no report at all is one entry, never twelve.
// `partial` holds the months the data may not cover whole (overview/steps.ts, partialMonths).
export function monthWall(
	byMonth: readonly { month: string; count: number | null }[],
	current: { month: string; through: string } | null,
	partial: ReadonlySet<string>,
): WallYear[] {
	const known = byMonth.filter((m): m is MonthCount => m.count !== null);
	if (known.length === 0) return [];
	const largest = Math.max(...known.map((m) => m.count));
	const whole = known.filter((m) => !partial.has(m.month)).map((m) => m.count);
	const most = whole.length > 0 ? Math.max(...whole) : null;
	const fewest = whole.length > 0 ? Math.min(...whole) : null;
	const stamp = (m: MonthCount): WallTile["stamp"] => {
		if (partial.has(m.month)) return null;
		if (m.count === most) return "most";
		return m.count === fewest ? "fewest" : null;
	};
	const years = known.map((m) => Number(m.month.slice(0, 4)));
	const out: WallYear[] = [];
	for (let year = Math.min(...years); year <= Math.max(...years); year++) {
		const months = known
			.filter((m) => m.month.startsWith(`${year}-`))
			.sort((a, b) => a.month.localeCompare(b.month));
		if (months.length === 0) {
			out.push({ year: String(year), published: false });
			continue;
		}
		const tiles = months.map((m) => ({
			month: m.month,
			count: m.count,
			through: current?.month === m.month ? current.through : null,
			stamp: stamp(m),
			scale: largest > 0 ? m.count / largest : 0,
		}));
		out.push({
			year: String(year),
			published: true,
			total: months.reduce((sum, m) => sum + m.count, 0),
			through: tiles.find((t) => t.through)?.through ?? null,
			tiles,
		});
	}
	return out;
}

// The nearest months on either side that have reports, skipping any gap.
export function neighbours(
	months: readonly MonthCount[],
	month: string,
): { previous: string | null; next: string | null } {
	const sorted = months.map((m) => m.month).sort();
	return {
		previous: sorted.filter((m) => m < month).at(-1) ?? null,
		next: sorted.find((m) => m > month) ?? null,
	};
}

export function exploreLink(month: string): string {
	return `/explore?from=${month}-01&to=${lastDay(month)}`;
}
