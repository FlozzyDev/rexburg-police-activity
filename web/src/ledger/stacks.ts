import { formatNumber } from "../lib/format";
import { GROUPS, groupRank } from "../lib/groups";
import { partialMonth, weekdayOf } from "./dates";
import {
	absent,
	absentHeight,
	at,
	bucketsBy,
	type Ctx,
	fillDown,
	fillUp,
	type Label,
	largest,
	type Metrics,
	MONTHS,
	type Planner,
	pitchOf,
	SLOT_GAP,
	shown,
	textWidth,
	WEEKDAYS,
	yearOf,
	yearSpan,
} from "./geometry";
import { throughWords } from "./summary";

export function months(ctx: Ctx, indices: readonly number[], width: number): Planner {
	const { m } = ctx;
	const L = m.lineHeight;
	const years = yearSpan(ctx, indices);
	const buckets = bucketsBy(
		indices,
		(i) => yearOf(ctx, i) * 12 + Number(ctx.reports[i]?.date.slice(5, 7)) - 1,
	);
	const tallest = new Map<number, number>();
	for (const [key, items] of buckets) {
		const year = Math.floor(key / 12);
		tallest.set(year, Math.max(tallest.get(year) ?? 0, items.length));
	}
	const lastDate = ctx.reports[indices.at(-1) ?? -1]?.date;
	const partial = lastDate ? partialMonth(lastDate) : null;
	const partialKey = partial
		? Number(partial.slice(0, 4)) * 12 + Number(partial.slice(5, 7)) - 1
		: -1;
	const slotW = width / 12;
	const short = textWidth(m, "MAR") + 2 > slotW;
	const counted = textWidth(m, "000") + 2 <= slotW - SLOT_GAP;

	return {
		maxBucket: largest(buckets.values()),
		plan(size, n) {
			const p = pitchOf(size);
			const perRow = Math.max(1, Math.floor((slotW - SLOT_GAP) / p));
			// Each year is as tall as its own busiest month, with that month's total just under the year.
			const rowsOf = (k: number) => Math.ceil(shown(k, n) / perRow) * p;
			// The month the reports stop in wears a hatched cap: it is not a whole month.
			const cap = Math.max(4, 2 * p);
			const partialH = rowsOf(buckets.get(partialKey)?.length ?? 0) + cap;
			const stackH = (year: number) =>
				Math.max(
					rowsOf(tallest.get(year) ?? 0),
					Math.floor(partialKey / 12) === year ? partialH : 0,
				);
			const rowH = (year: number) => 3 * L + stackH(year) + L / 2;
			let height = 0;
			for (const y of years) height += y.present ? rowH(y.year) : absentHeight(m);
			return {
				height,
				place(ox, oy) {
					const labels: Label[] = [];
					let y = oy;
					for (const yr of years) {
						if (!yr.present) {
							labels.push(absent(ctx, yr.year, ox, y, width));
							y += absentHeight(m);
							continue;
						}
						labels.push({
							text: String(yr.year),
							x: ox,
							y: y + L / 2,
							kind: "year",
							align: "start",
						});
						const base = y + 2 * L + stackH(yr.year);
						MONTHS.forEach((name, mi) => {
							const x = ox + mi * slotW;
							const mid = x + (perRow * p) / 2;
							const text = short ? name.slice(0, 1) : name;
							const inside = (t: string) =>
								Math.min(ox + width - textWidth(m, t) / 2, Math.max(ox + textWidth(m, t) / 2, mid));
							labels.push({
								text,
								x: inside(text),
								y: base + L / 2 + 2,
								kind: "month",
								align: "middle",
							});
							const items = buckets.get(yr.year * 12 + mi);
							if (!items) return;
							fillUp(ctx, items, x, base, perRow, size, n);
							let top = base - rowsOf(items.length);
							if (yr.year * 12 + mi === partialKey && lastDate) {
								top -= cap;
								ctx.bands.push({ x, y: top, width: perRow * p - (p - size), height: cap - 1 });
								const note = throughWords(lastDate);
								const after = ox + textWidth(m, `${yr.year}  `);
								const nx = Math.max(after + textWidth(m, note) / 2, inside(note));
								labels.push({ text: note, x: nx, y: y + L / 2, kind: "partial", align: "middle" });
							}
							if (!counted) return;
							const count = formatNumber(items.length);
							labels.push({
								text: count,
								x: inside(count),
								y: top - L / 2,
								kind: "count",
								align: "middle",
							});
						});
						y += rowH(yr.year);
					}
					return labels;
				},
			};
		},
	};
}

// Columns with their name and count under a shared baseline.
function columns(ctx: Ctx, buckets: number[][], names: string[][], width: number): Planner {
	const { m } = ctx;
	const L = m.lineHeight;
	const slotW = width / buckets.length;
	const lines = Math.max(...names.map((n) => n.length)) + 1;
	return {
		maxBucket: largest(buckets),
		plan(size, n) {
			const p = pitchOf(size);
			const perRow = Math.max(1, Math.floor((slotW - SLOT_GAP) / p));
			const stackH = Math.ceil(shown(largest(buckets), n) / perRow) * p;
			return {
				height: stackH + lines * L + 4,
				place(ox, oy) {
					const labels: Label[] = [];
					const base = oy + stackH;
					buckets.forEach((items, b) => {
						const x = ox + b * slotW;
						const mid = x + (perRow * p) / 2;
						const words = at(names, b);
						words.forEach((text, li) => {
							labels.push({
								text,
								x: mid,
								y: base + 4 + (li + 0.5) * L,
								kind: "column",
								align: "middle",
							});
						});
						const text = formatNumber(items.length);
						labels.push({
							text,
							x: mid,
							y: base + 4 + (words.length + 0.5) * L,
							kind: "count",
							align: "middle",
						});
						fillUp(ctx, items, x, base, perRow, size, n);
					});
					return labels;
				},
			};
		},
	};
}

// Bands across the full width, a name and count above each.
function bands(ctx: Ctx, buckets: number[][], names: string[], width: number): Planner {
	const { m } = ctx;
	const L = m.lineHeight;
	return {
		maxBucket: largest(buckets),
		plan(size, n) {
			const p = pitchOf(size);
			const perRow = Math.max(1, Math.floor((width + 1) / p));
			const heights = buckets.map((b) => L + Math.ceil(shown(b.length, n) / perRow) * p + L / 2);
			return {
				height: heights.reduce((a, b) => a + b, 0),
				place(ox, oy) {
					const labels: Label[] = [];
					let y = oy;
					buckets.forEach((items, b) => {
						labels.push({
							text: at(names, b),
							x: ox,
							y: y + L / 2,
							kind: "column",
							align: "start",
						});
						labels.push({
							text: formatNumber(items.length),
							x: ox + width,
							y: y + L / 2,
							kind: "count",
							align: "end",
						});
						fillDown(ctx, items, ox, y + L, perRow, size, n);
						y += at(heights, b);
					});
					return labels;
				},
			};
		},
	};
}

function wrap(m: Metrics, name: string, width: number): string[] | null {
	const lines: string[] = [];
	for (const word of name.split(" ")) {
		if (textWidth(m, word) > width) return null;
		const last = lines.at(-1);
		if (last !== undefined && textWidth(m, `${last} ${word}`) <= width)
			lines[lines.length - 1] = `${last} ${word}`;
		else lines.push(word);
	}
	return lines;
}

export function groups(ctx: Ctx, indices: readonly number[], width: number): Planner {
	const byRank = bucketsBy(indices, (i) => groupRank(ctx.reports[i]?.group ?? ""));
	const buckets = GROUPS.map((_, r) => byRank.get(r) ?? []);
	const slot = width / GROUPS.length - SLOT_GAP;
	const wrapped = GROUPS.map((g) => wrap(ctx.m, g.name.toUpperCase(), slot));
	if (wrapped.every((w) => w !== null)) return columns(ctx, buckets, wrapped as string[][], width);
	return bands(
		ctx,
		buckets,
		GROUPS.map((g) => g.name.toUpperCase()),
		width,
	);
}

export function weekdays(ctx: Ctx, indices: readonly number[], width: number): Planner {
	const byDay = bucketsBy(indices, (i) => weekdayOf(ctx.days[i] ?? 0));
	const buckets = WEEKDAYS.map((_, d) => byDay.get(d) ?? []);
	const short = textWidth(ctx.m, "SUN") + 2 > width / 7 - SLOT_GAP;
	return columns(
		ctx,
		buckets,
		WEEKDAYS.map((d) => [short ? d.slice(0, 1) : d]),
		width,
	);
}
