export type Timing = { duration: number; stagger: number; ease: (t: number) => number };

// Where every mark is and how big: x, y pairs and one side per mark, NaN x for no mark.
export type Marks = { positions: Float32Array; sizes: Float32Array };
// The marks at one moment of a move, with their opacity.
export type Frame = Marks & { alpha: Float32Array };

// The design's easing, cubic-bezier(0.2, 0.8, 0.2, 1), solved for y at x by Newton steps.
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
	const at = (a: number, b: number, t: number) =>
		3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
	const slope = (a: number, b: number, t: number) =>
		3 * a * (1 - t) ** 2 + 6 * (b - a) * t * (1 - t) + 3 * (1 - b) * t * t;
	return (x) => {
		if (x <= 0) return 0;
		if (x >= 1) return 1;
		let t = x;
		for (let i = 0; i < 6; i++) {
			const d = slope(x1, x2, t);
			if (Math.abs(d) < 1e-6) break;
			t = Math.min(1, Math.max(0, t - (at(x1, x2, t) - x) / d));
		}
		return at(y1, y2, t);
	};
}

// A curve sampled once, so a frame of twenty thousand marks reads a table instead of solving it.
export function tabulate(f: (t: number) => number, steps: number): (t: number) => number {
	const table = Float32Array.from({ length: steps + 1 }, (_, i) => f(i / steps));
	return (t) => {
		if (t <= 0) return 0;
		if (t >= 1) return 1;
		const x = t * steps;
		const i = Math.floor(x);
		const a = table[i] as number;
		return a + ((table[i + 1] as number) - a) * (x - i);
	};
}

export const EASE = cubicBezier(0.2, 0.8, 0.2, 1);
export const MARKS: Timing = { duration: 900, stagger: 240, ease: tabulate(EASE, 512) };

// Each report's start in the stagger, 0 for the first day and 1 for the last.
export function dateDelays(days: Int32Array): Float32Array {
	let first = Number.POSITIVE_INFINITY;
	let last = Number.NEGATIVE_INFINITY;
	for (const d of days) {
		first = Math.min(first, d);
		last = Math.max(last, d);
	}
	const span = last - first || 1;
	return Float32Array.from(days, (d) => (d - first) / span);
}

export function emptyFrame(count: number): Frame {
	return {
		positions: new Float32Array(count * 2),
		sizes: new Float32Array(count),
		alpha: new Float32Array(count),
	};
}

// Writes the moment `elapsed` ms into a move from one layout to another into `out`. A mark with
// no place in `from` fades in where it lands; one with no place in `to` fades out where it was.
// `from.alpha`, when given, is where an interrupted move left each mark's opacity.
// Returns true when every mark has arrived.
export function tween(
	from: Marks & { alpha?: Float32Array },
	to: Marks,
	delays: Float32Array,
	elapsed: number,
	timing: Timing,
	out: Frame,
): boolean {
	const travel = Math.max(1, timing.duration - timing.stagger);
	const { positions, sizes, alpha } = out;
	const count = delays.length;
	for (let i = 0; i < count; i++) {
		const local = (elapsed - (delays[i] ?? 0) * timing.stagger) / travel;
		const t = timing.ease(local <= 0 ? 0 : Math.min(local, 1));
		const fx = from.positions[2 * i] as number;
		const fy = from.positions[2 * i + 1] as number;
		const tx = to.positions[2 * i] as number;
		const ty = to.positions[2 * i + 1] as number;
		const fs = from.sizes[i] as number;
		const ts = to.sizes[i] as number;
		const was = from.alpha ? (from.alpha[i] as number) : 1;
		const had = !Number.isNaN(fx) && was > 0;
		const has = !Number.isNaN(tx);
		if (had && has) {
			positions[2 * i] = fx + (tx - fx) * t;
			positions[2 * i + 1] = fy + (ty - fy) * t;
			sizes[i] = fs + (ts - fs) * t;
			alpha[i] = was + (1 - was) * t;
		} else if (has) {
			positions[2 * i] = tx;
			positions[2 * i + 1] = ty;
			sizes[i] = ts;
			alpha[i] = t;
		} else if (had) {
			positions[2 * i] = fx;
			positions[2 * i + 1] = fy;
			sizes[i] = fs;
			alpha[i] = was * (1 - t);
		} else {
			positions[2 * i] = Number.NaN;
			positions[2 * i + 1] = Number.NaN;
			alpha[i] = 0;
		}
	}
	return elapsed >= timing.duration;
}
