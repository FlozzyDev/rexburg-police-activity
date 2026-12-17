import type { ReportRow } from "../../../src/api/types";
import type { Cell, Placed, Rect } from "../ledger/layouts";
import { reportDays } from "../ledger/layouts";
import { GROUPS, groupRank } from "../lib/groups";

// One day's reports standing on its calendar cell. x and z are the cell's corner on the flat
// wall (z is the wall's y), in CSS pixels; `first` is the column's first box among the instances.
export type Column = {
	date: string;
	count: number;
	x: number;
	z: number;
	width: number;
	depth: number;
	first: number;
};

export type Plate = Rect & { year: string };

export type Skyline = {
	columns: Column[];
	// One box per report, column by column and bottom up in group order: its column, its level
	// from the floor (0 is the bottom box) and its group's rank (its colour).
	column: Uint32Array;
	level: Uint16Array;
	group: Uint8Array;
	tallest: number;
	// The height of one box, so the tallest column stands at a share of the wall's depth.
	unit: number;
	// The base each year's columns stand on, and the unpublished years between them.
	plates: Plate[];
	slabs: Rect[];
	// The flat extent of the cells, plates and slabs.
	bounds: Rect;
	// Reports whose day has no cell on the wall; none when the wall came from the same reports.
	missing: number;
};

const TALLEST_SHARE = 0.4;
const OTHER = GROUPS.length - 1;

// Other is laid at the bottom of a column, so its grey never roofs the skyline; the rest stand
// above it in the fixed group order, which says nothing about how many each has.
export function standing(rank: number): number {
	return rank === OTHER ? -1 : rank;
}
const PLATE_MARGIN = 6;

function extent(rects: readonly Rect[]): Rect {
	let x0 = Number.POSITIVE_INFINITY;
	let z0 = Number.POSITIVE_INFINITY;
	let x1 = Number.NEGATIVE_INFINITY;
	let z1 = Number.NEGATIVE_INFINITY;
	for (const r of rects) {
		x0 = Math.min(x0, r.x);
		z0 = Math.min(z0, r.y);
		x1 = Math.max(x1, r.x + r.width);
		z1 = Math.max(z1, r.y + r.height);
	}
	if (x0 > x1) return { x: 0, y: 0, width: 0, height: 0 };
	return { x: x0, y: z0, width: x1 - x0, height: z1 - z0 };
}

function grow(r: Rect, by: number): Rect {
	return { x: r.x - by, y: r.y - by, width: r.width + 2 * by, height: r.height + 2 * by };
}

// The flat calendar raised: every report a box on its day's cell, from the same placing the
// flat wall drew, so the two views show the same reports in the same places.
export function skyline(
	reports: readonly ReportRow[],
	placed: Pick<Placed, "cells" | "bands">,
): Skyline {
	const days = reportDays(reports);
	const byDay = new Map<number, number[]>();
	for (let i = 0; i < reports.length; i++) {
		const d = days[i] as number;
		const list = byDay.get(d);
		if (list) list.push(i);
		else byDay.set(d, [i]);
	}
	const cells = [...placed.cells].sort((a, b) => a.day - b.day);
	const columns: Column[] = [];
	const column: number[] = [];
	const level: number[] = [];
	const group: number[] = [];
	const yearCells = new Map<string, Cell[]>();
	let placedReports = 0;
	let tallest = 0;
	for (const cell of cells) {
		const items = byDay.get(cell.day);
		if (!items || items.length === 0) continue;
		const ranked = items
			.map((i) => ({ i, rank: groupRank((reports[i] as ReportRow).group) }))
			.sort((a, b) => standing(a.rank) - standing(b.rank) || a.i - b.i);
		const date = (reports[items[0] as number] as ReportRow).date;
		const c = columns.length;
		columns.push({
			date,
			count: items.length,
			x: cell.x,
			z: cell.y,
			width: cell.width,
			depth: cell.height,
			first: column.length,
		});
		ranked.forEach((r, k) => {
			column.push(c);
			level.push(k);
			group.push(r.rank);
		});
		placedReports += items.length;
		tallest = Math.max(tallest, items.length);
		const year = date.slice(0, 4);
		const list = yearCells.get(year);
		if (list) list.push(cell);
		else yearCells.set(year, [cell]);
	}
	const plates = [...yearCells].map(([year, list]) => ({
		...grow(extent(list), PLATE_MARGIN),
		year,
	}));
	const slabs = placed.bands.map((b) => ({ ...b }));
	const bounds = extent([...plates, ...slabs]);
	return {
		columns,
		column: Uint32Array.from(column),
		level: Uint16Array.from(level),
		group: Uint8Array.from(group),
		tallest,
		unit: tallest > 0 ? (TALLEST_SHARE * bounds.height) / tallest : 1,
		plates,
		slabs,
		bounds,
		missing: reports.length - placedReports,
	};
}
