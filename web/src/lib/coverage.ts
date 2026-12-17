import type { MonthCount, SourceFileStatus } from "../../../src/api/types";
import { dayNumber } from "../ledger/dates";
import { monthBuckets, scaleFor, unpublishedRuns, xOf } from "./brush";
import type { DataRange } from "./explore";
import { dateOfDay, type Period, publishedYears } from "./periods";

// Places across the span as shares of its width, 0 to 1; a day is a slot of equal width.
export type Placed = Period & { left: number; width: number };
export type CoverageBar = Placed & { file: SourceFileStatus };
export type Overlap = Placed & { files: number };

export type Coverage = {
	span: Period;
	// One per file whose rows' dates are known, oldest first, placed by those dates.
	bars: CoverageBar[];
	unpublished: Placed[];
	// Each run of days whose reports more than one file holds, with how many.
	overlaps: Overlap[];
	years: { year: string; left: number }[];
};

type Dated = SourceFileStatus & { firstDate: string; lastDate: string };

const isDated = (f: SourceFileStatus): f is Dated => f.firstDate !== null && f.lastDate !== null;

const rowDates = (f: Dated): Period => ({ from: f.firstDate, to: f.lastDate });

// The source files on one line of time, from the first report to the last. A file is drawn by the
// dates its rows run between, not the range its header asks for.
export function coverageLayout(
	files: readonly SourceFileStatus[],
	months: readonly MonthCount[],
	range: DataRange | null,
): Coverage | null {
	const dated = files
		.filter(isDated)
		.sort((a, b) =>
			a.firstDate === b.firstDate
				? a.lastDate.localeCompare(b.lastDate) || a.label.localeCompare(b.label)
				: a.firstDate < b.firstDate
					? -1
					: 1,
		);
	const starts = [...dated.map((f) => f.firstDate), ...(range ? [range.first] : [])];
	const ends = [...dated.map((f) => f.lastDate), ...(range ? [range.last] : [])];
	if (starts.length === 0) return null;
	const span = { from: starts.sort()[0] as string, to: ends.sort().at(-1) as string };
	const scale = scaleFor({ first: span.from, last: span.to }, 0, 1);
	const place = (p: Period): Placed => {
		const left = xOf(scale, p.from);
		return { ...p, left, width: xOf(scale, dateOfDay(dayNumber(p.to) + 1)) - left };
	};

	const buckets = monthBuckets({ first: span.from, last: span.to }, months, publishedYears(months));
	const years: Coverage["years"] = [];
	for (let y = Number(span.from.slice(0, 4)); y <= Number(span.to.slice(0, 4)); y++) {
		const start = `${y}-01-01`;
		years.push({ year: String(y), left: xOf(scale, start < span.from ? span.from : start) });
	}

	return {
		span,
		bars: dated.map((file) => ({ ...place(rowDates(file)), file })),
		unpublished: unpublishedRuns(buckets).map(place),
		overlaps: overlapRuns(dated.map(rowDates)).map((o) => ({ ...place(o), files: o.files })),
		years,
	};
}

// Runs of days covered by two or more of the periods, merged while the count stays the same.
export function overlapRuns(periods: readonly Period[]): (Period & { files: number })[] {
	const change = new Map<number, number>();
	for (const p of periods) {
		const a = dayNumber(p.from);
		const b = dayNumber(p.to) + 1;
		change.set(a, (change.get(a) ?? 0) + 1);
		change.set(b, (change.get(b) ?? 0) - 1);
	}
	const days = [...change.keys()].sort((a, b) => a - b);
	const out: (Period & { files: number })[] = [];
	let depth = 0;
	days.forEach((day, i) => {
		depth += change.get(day) ?? 0;
		const next = days[i + 1];
		if (depth < 2 || next === undefined) return;
		const from = dateOfDay(day);
		const to = dateOfDay(next - 1);
		const last = out.at(-1);
		if (last && last.files === depth && dayNumber(last.to) + 1 === day) last.to = to;
		else out.push({ from, to, files: depth });
	});
	return out;
}
