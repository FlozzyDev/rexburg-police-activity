import { dayNumber, daysInMonth, pad2, weekdayOf } from "./dates";
import {
	absent,
	absentHeight,
	at,
	bucketsBy,
	CELL_GAP,
	type Ctx,
	fillDown,
	type Label,
	largest,
	MONTHS,
	type Planner,
	pitchOf,
	shown,
	spaced,
	textWidth,
	WEEKDAYS,
	yearOf,
	yearSpan,
} from "./geometry";

// The count at quantile q of counts in ascending order.
function quantile(sorted: readonly number[], q: number): number {
	return sorted[Math.floor(q * (sorted.length - 1))] ?? 1;
}

const MIN_SQUEEZED = 1;

// The busiest days do not fit an ordinary cell; their marks shrink to share it.
function squeeze(k: number, c: number, r: number, p: number): { across: number; pitch: number } {
	let best = { across: c, pitch: 0 };
	for (let across = c; across <= k; across++) {
		const pitch = Math.min((c * p) / across, (r * p) / Math.ceil(k / across));
		if (pitch > best.pitch) best = { across, pitch };
	}
	return best;
}

// A period of up to this many weeks runs as one strip of its own weeks, across a year's end if it
// crosses one; a longer one is set out a calendar year to a row.
const STRIP_WEEKS = 53;

// The most a strip's weeks stand apart, as a share of a cell's width.
const SPREAD = 0.75;

// A run of weeks drawn as one block of rows: a calendar year, or the weeks of a short period.
type Segment = {
	year: number;
	present: boolean;
	// The Sunday that starts the segment's first column, as a day number.
	sunday: number;
	firstDay: number;
	lastDay: number;
	weeks: number;
};

function segments(ctx: Ctx, indices: readonly number[], first: number, last: number): Segment[] {
	const sunday = first - weekdayOf(first);
	const span = Math.floor((last - sunday) / 7) + 1;
	if (indices.length > 0 && span <= STRIP_WEEKS) {
		return [
			{
				year: calendarYear(first),
				present: true,
				sunday,
				firstDay: first,
				lastDay: last,
				weeks: span,
			},
		];
	}
	return yearSpan(ctx, indices).map((y) => {
		const jan1 = dayNumber(`${y.year}-01-01`);
		const dec31 = dayNumber(`${y.year}-12-31`);
		const start = jan1 - weekdayOf(jan1);
		return {
			...y,
			sunday: start,
			firstDay: jan1,
			lastDay: dec31,
			weeks: Math.floor((dec31 - start) / 7) + 1,
		};
	});
}

// The months a segment shows, each with the day its name is set at.
function monthsOf(seg: Segment): { year: number; month: number; from: number }[] {
	const out = [];
	for (let y = calendarYear(seg.firstDay); y <= calendarYear(seg.lastDay); y++) {
		for (let mi = 0; mi < 12; mi++) {
			const start = dayNumber(`${y}-${pad2(mi + 1)}-01`);
			const end = start + daysInMonth(`${y}-${pad2(mi + 1)}`) - 1;
			if (start > seg.lastDay || end < seg.firstDay) continue;
			out.push({ year: y, month: mi, from: Math.max(start, seg.firstDay) });
		}
	}
	return out;
}

// The calendar year a day number falls in.
function calendarYear(day: number): number {
	let y = 1970 + Math.floor(day / 365.2425);
	while (dayNumber(`${y + 1}-01-01`) <= day) y++;
	while (dayNumber(`${y}-01-01`) > day) y--;
	return y;
}

export function wall(ctx: Ctx, indices: readonly number[], width: number): Planner {
	const { m } = ctx;
	const L = m.lineHeight;
	const days = bucketsBy(indices, (i) => ctx.days[i] ?? 0);
	let first = Number.POSITIVE_INFINITY;
	let last = Number.NEGATIVE_INFINITY;
	for (const d of days.keys()) {
		first = Math.min(first, d);
		last = Math.max(last, d);
	}
	const segs = segments(ctx, indices, first, last);
	const strip = segs.length === 1 && segs[0]?.firstDay === first && segs[0]?.lastDay === last;
	const byYear = new Map(segs.map((v) => [v.year, v]));
	const segOf = (i: number) => (strip ? segs[0] : byYear.get(yearOf(ctx, i)));
	const gutter = m.charWidth + 6;
	const usable = Math.max(1, width - gutter);
	const counts = [...days.values()].map((d) => d.length).sort((a, b) => a - b);

	return {
		maxBucket: largest(days.values()),
		plan(size, n, shape = {}) {
			const p = pitchOf(size);
			// A cell is shaped for an ordinary busy day, so a day reads as a small block; the few
			// days past the 95th percentile squeeze their marks into it.
			const shownCounts = counts.map((k) => shown(k, n));
			const typical = quantile(shownCounts, 0.9);
			let c = shape.across ?? Math.max(1, Math.round(Math.sqrt(typical)));
			const weeks = Math.max(1, ...segs.map((sg) => sg.weeks));
			// A strip with room to spare widens its cells, keeping a typical day on two rows or more;
			// if its weeks would still stand further apart than three quarters of a cell, the cells
			// widen on, up to a typical day on one row, so the width goes to the days, not the gaps.
			if (strip && shape.across === undefined && weeks * (c * p + CELL_GAP) <= usable) {
				const widest = Math.max(c, Math.ceil(typical / 2));
				c = Math.min(widest, Math.max(c, Math.floor((usable / weeks - CELL_GAP) / p)));
				const gap = (k: number) => usable / weeks - (k * p + CELL_GAP);
				while (c < typical && gap(c) > SPREAD * c * p && gap(c + 1) >= 0) c += 1;
			}
			const r = Math.max(1, Math.ceil(quantile(shownCounts, 0.95) / c));
			const cellW = c * p + CELL_GAP;
			const across = Math.min(54, Math.floor(usable / cellW));
			if (across < 1) return { height: Number.POSITIVE_INFINITY, place: () => [] };
			const rowsOf = (sg: Segment) => Math.ceil(sg.weeks / across);
			let rows = 0;
			let height = 0;
			for (const sg of segs) {
				if (!sg.present) height += absentHeight(m);
				else {
					rows += rowsOf(sg);
					height += L + rowsOf(sg) * (L + 7 * (r * p + CELL_GAP) + L / 2);
				}
			}
			// Spare height is shared out between the weekday rows.
			const spare =
				shape.fillTo !== undefined && rows > 0 && height < shape.fillTo
					? (shape.fillTo - height) / (7 * rows)
					: 0;
			const cellH = r * p + CELL_GAP + spare;
			const rowH = L + 7 * cellH + L / 2;
			const per = new Map(segs.map((sg) => [sg.year, Math.ceil(sg.weeks / rowsOf(sg))]));
			const wraps = segs.some((sg) => sg.present && rowsOf(sg) > 1);
			// A strip on one row spreads its weeks apart, by no more than SPREAD of a cell, and stands
			// in the middle of the width that is left.
			const spreadW =
				strip && !wraps ? Math.min(SPREAD * c * p, (usable - weeks * cellW) / weeks) : 0;
			const colW = cellW + Math.max(0, spreadW);
			const lead = strip && !wraps ? Math.max(0, (usable - weeks * colW) / 2) : 0;
			// A wrapped year's rows are shorter than the width; a missing year's band matches them.
			const bandWeeks = wraps ? Math.max(...per.values()) : across;
			return {
				height: height + spare * 7 * rows,
				wraps,
				across: c,
				place(left, oy) {
					const ox = left + lead;
					const labels: Label[] = [];
					const firstRow = new Map<number, number>();
					const step = Math.max(1, Math.ceil((L * 0.8) / cellH));
					let y = oy;
					for (const sg of segs) {
						if (!sg.present) {
							labels.push(absent(ctx, sg.year, ox + gutter, y, bandWeeks * cellW - CELL_GAP));
							y += absentHeight(m);
							continue;
						}
						const years: Label[] = [
							{ text: String(sg.year), x: ox, y: y + L / 2, kind: "year", align: "start" },
						];
						y += L;
						firstRow.set(sg.year, y);
						const w = per.get(sg.year) ?? 1;
						const R = Math.ceil(sg.weeks / w);
						const lines: Label[][] = Array.from({ length: R }, () => []);
						for (const mo of monthsOf(sg)) {
							const name = at(MONTHS, mo.month);
							const week = Math.floor((mo.from - sg.sunday) / 7);
							const text = textWidth(m, name) + m.charWidth < colW * 4 ? name : name.slice(0, 1);
							let k = Math.floor(week / w);
							let x = ox + gutter + (week - k * w) * colW;
							// A month starting at the end of a row is named at the start of the next.
							if (x + textWidth(m, text) > ox + gutter + w * colW && k + 1 < R) {
								k += 1;
								x = ox + gutter;
							}
							at(lines, k).push({
								text,
								x,
								y: y + k * rowH + L / 2,
								kind: "month",
								align: "start",
							});
							// A strip across a year's end names the new year above its January.
							if (mo.month === 0 && mo.year !== sg.year && k === 0)
								years.push({
									text: String(mo.year),
									x,
									y: y - L / 2,
									kind: "year",
									align: "start",
								});
						}
						labels.push(...spaced(m, years));
						for (let k = 0; k < R; k++) {
							labels.push(...spaced(m, at(lines, k)));
							const top = y + k * rowH + L;
							for (let wd = 0; wd < 7; wd++) {
								if (step > 1 && (wd === 0 || (wd - 1) % step !== 0)) continue;
								const text = at(WEEKDAYS, wd).slice(0, 1);
								const ly = top + wd * cellH + Math.min(cellH - CELL_GAP, L) / 2;
								labels.push({ text, x: ox, y: ly, kind: "weekday", align: "start" });
							}
						}
						y += R * rowH;
					}
					const inside = p - size;
					for (const [day, items] of days) {
						const sg = segOf(at(items, 0));
						const w = sg && per.get(sg.year);
						const top = sg && firstRow.get(sg.year);
						if (!sg || !w || top === undefined) continue;
						const week = Math.floor((day - sg.sunday) / 7);
						const k = Math.floor(week / w);
						const x = ox + gutter + (week - k * w) * colW;
						const cellY = top + k * rowH + L + weekdayOf(day) * cellH;
						ctx.cells.push({ day, x, y: cellY, width: c * p - inside, height: r * p - inside });
						const k2 = shown(items.length, n);
						if (k2 <= c * r) fillDown(ctx, items, x, cellY, c, size, n);
						else {
							// A squeezed mark stays at least 1px; past that the day keeps one in every n * f.
							let f = 1;
							let fit = squeeze(k2, c, r, p);
							while ((fit.pitch * size) / p < MIN_SQUEEZED && f < k2) {
								f++;
								fit = squeeze(Math.ceil(k2 / f), c, r, p);
							}
							if (f > 1) ctx.thinnedDays++;
							const s = (fit.pitch * size) / p;
							fillDown(ctx, items, x, cellY, fit.across, s, n * f, fit.pitch);
						}
					}
					return labels;
				},
			};
		},
	};
}
