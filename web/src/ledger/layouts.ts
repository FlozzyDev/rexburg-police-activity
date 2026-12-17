import type { ReportRow } from "../../../src/api/types";
import { formatNumber } from "../lib/format";
import { dayNumber } from "./dates";
import {
	type Box,
	type Ctx,
	type Label,
	type LayoutSpec,
	type Metrics,
	type Period,
	type Placed,
	type Plan,
	type Planner,
	type Shape,
	SIZES,
	SPLIT_GUTTER,
	SPLIT_SIDE_BY_SIDE,
} from "./geometry";
import { groups, months, weekdays } from "./stacks";
import { wall } from "./wall";

export type {
	Box,
	Cell,
	Inner,
	Label,
	LabelKind,
	LayoutName,
	LayoutSpec,
	Metrics,
	Period,
	Placed,
	Rect,
} from "./geometry";

// A period named for its one year does not need that year named again under it.
function unrepeated(labels: Label[], period: Period): Label[] {
	return labels.filter((l) => !(l.kind === "year" && l.text === period.label));
}

function split(
	ctx: Ctx,
	indices: readonly number[],
	spec: Extract<LayoutSpec, { name: "split" }>,
	width: number,
): Planner {
	const { m } = ctx;
	const L = m.lineHeight;
	const a: number[] = [];
	const b: number[] = [];
	for (const i of indices) {
		const r = ctx.reports[i] as ReportRow;
		if (spec.a.includes(r)) a.push(i);
		else if (spec.b.includes(r)) b.push(i);
	}
	const side = width >= SPLIT_SIDE_BY_SIDE;
	const half = side ? (width - SPLIT_GUTTER) / 2 : width;
	const inner = spec.inner === "wall" ? wall : months;
	const pa = inner(ctx, a, half);
	const pb = inner(ctx, b, half);
	const heading = (period: Period, items: number[], x: number, y: number): Label[] => [
		{ text: period.label, x, y: y + L / 2, kind: "period", align: "start" },
		{
			text: `${formatNumber(items.length)} reports`,
			x: x + half,
			y: y + L / 2,
			kind: "count",
			align: "end",
		},
	];
	return {
		maxBucket: Math.max(pa.maxBucket, pb.maxBucket),
		plan(size, n) {
			const head = 1.5 * L;
			const A = pa.plan(size, n);
			const B = pb.plan(size, n);
			return {
				height: side ? head + Math.max(A.height, B.height) : 2 * head + L + A.height + B.height,
				place(ox, oy) {
					const bx = side ? ox + half + SPLIT_GUTTER : ox;
					const by = side ? oy : oy + head + A.height + L;
					return [
						...heading(spec.a, a, ox, oy),
						...unrepeated(A.place(ox, oy + head), spec.a),
						...heading(spec.b, b, bx, by),
						...unrepeated(B.place(bx, by + head), spec.b),
					];
				},
			};
		},
	};
}

function planner(ctx: Ctx, spec: LayoutSpec, width: number): Planner {
	const all = ctx.reports.map((_, i) => i);
	switch (spec.name) {
		case "wall":
			return wall(ctx, all, width);
		case "months":
			return months(ctx, all, width);
		case "weekdays":
			return weekdays(ctx, all, width);
		case "groups":
			return groups(ctx, all, width);
		case "split":
			return split(ctx, all, spec, width);
	}
}

export function markCount(positions: Float32Array): number {
	let n = 0;
	for (let i = 0; i < positions.length; i += 2) if (!Number.isNaN(positions[i] as number)) n++;
	return n;
}

export function reportDays(reports: readonly ReportRow[]): Int32Array {
	return Int32Array.from(reports, (r) => dayNumber(r.date));
}

// A calendar year kept on one row by marks no smaller than this, rather than wrapped with larger ones.
const ONE_RUN = 3;
// The largest mark a calendar asked to fill its box may grow to, and the widest cell it may take.
const FILL_SIZE = 16;
const FILL_ACROSS = 12;

type Choice = { plan: Plan; size: number; n: number; shape?: Shape };

// A calendar that wraps a year tries smaller marks, and cells a mark or two narrower, on one row.
function oneRun(p: Planner, box: Box, wrapped: Choice): Choice | null {
	const across = wrapped.plan.across ?? 1;
	for (const size of SIZES) {
		if (size > wrapped.size || size < ONE_RUN) continue;
		for (let a = across; a >= Math.max(1, across - 2); a--) {
			const shape = a === across ? undefined : { across: a };
			const plan = p.plan(size, 1, shape);
			if (plan.height <= box.height && !plan.wraps) return { plan, size, n: 1, shape };
		}
	}
	return null;
}

// Among calendars that fit, the one with the largest marks, then the one that fills more height.
function filling(p: Planner, box: Box, from: number): Choice | null {
	for (let size = FILL_SIZE; size >= from; size--) {
		let best: Choice | null = null;
		for (let across = 1; across <= FILL_ACROSS; across++) {
			const plan = p.plan(size, 1, { across });
			if (plan.height <= box.height && (!best || plan.height > best.plan.height))
				best = { plan, size, n: 1, shape: { across } };
		}
		if (best) return best;
	}
	return null;
}

// The largest mark, up to 8px, that fits one per report; past 2px, one mark for every n reports.
// A calendar prefers each year on one row when that keeps marks of 3px or more. `height` is what
// the arrangement needs, which may be less than the box, except for a calendar asked to fill it.
export function layout(
	reports: readonly ReportRow[],
	box: Box,
	spec: LayoutSpec,
	metrics: Metrics,
	days: Int32Array = reportDays(reports),
): Placed {
	const ctx: Ctx = {
		reports,
		days,
		m: metrics,
		out: new Float32Array(reports.length * 2).fill(Number.NaN),
		sizes: new Float32Array(reports.length),
		bands: [],
		cells: [],
		thinnedDays: 0,
	};
	const p = planner(ctx, spec, box.width);
	let chosen: Choice | null = null;
	for (const size of SIZES) {
		const plan = p.plan(size, 1);
		if (plan.height > box.height) continue;
		chosen = { plan, size, n: 1 };
		break;
	}
	if (chosen?.plan.wraps) chosen = oneRun(p, box, chosen) ?? chosen;
	for (let n = 2; chosen === null; n++) {
		const plan = p.plan(2, n);
		if (plan.height <= box.height || n >= p.maxBucket) chosen = { plan, size: 2, n };
	}
	if (spec.name === "wall" && spec.fill) {
		const grown = (chosen.n === 1 && filling(p, box, chosen.size)) || chosen;
		chosen = {
			...grown,
			plan: p.plan(grown.size, grown.n, { ...grown.shape, fillTo: box.height }),
		};
	}
	const labels = chosen.plan.place(0, 0);
	return {
		positions: ctx.out,
		sizes: ctx.sizes,
		labels,
		bands: ctx.bands,
		cells: ctx.cells,
		size: chosen.size,
		thinned: chosen.n,
		thinnedDays: ctx.thinnedDays,
		marks: markCount(ctx.out),
		height: chosen.plan.height,
	};
}
