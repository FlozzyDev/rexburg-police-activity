import { describe, expect, it } from "vitest";
import {
	cubicBezier,
	dateDelays,
	EASE,
	emptyFrame,
	MARKS,
	type Timing,
	tabulate,
	tween,
} from "./tween";

const LINEAR: Timing = { duration: 1000, stagger: 0, ease: (t) => t };
const marks = (xy: number[], size = 4) => ({
	positions: Float32Array.from(xy),
	sizes: new Float32Array(xy.length / 2).fill(size),
});

describe("tween", () => {
	const from = marks([0, 0, Number.NaN, Number.NaN, 10, 10], 2);
	const to = marks([100, 50, 20, 30, Number.NaN, Number.NaN], 6);
	const delays = new Float32Array(3);

	it("moves marks in both layouts and fades the others in place", () => {
		const out = emptyFrame(3);
		expect(tween(from, to, delays, 500, LINEAR, out)).toBe(false);
		expect([...out.positions.slice(0, 2)]).toEqual([50, 25]);
		expect([...out.positions.slice(2, 4)]).toEqual([20, 30]);
		expect(out.alpha[1]).toBeCloseTo(0.5);
		expect([...out.positions.slice(4, 6)]).toEqual([10, 10]);
		expect(out.alpha[2]).toBeCloseTo(0.5);
		expect([...out.sizes]).toEqual([4, 6, 2]);
	});

	it("carries on from where an interrupted move left each mark's opacity", () => {
		const out = emptyFrame(3);
		const halfway = { ...marks([0, 0, 5, 5, 10, 10], 4), alpha: Float32Array.of(0.5, 0.25, 0) };
		tween(halfway, marks([100, 0, Number.NaN, Number.NaN, 20, 20]), delays, 500, LINEAR, out);
		expect(out.alpha[0]).toBeCloseTo(0.75);
		expect(out.alpha[1]).toBeCloseTo(0.125);
		expect(out.alpha[2]).toBeCloseTo(0.5);
		expect([...out.positions.slice(4, 6)]).toEqual([20, 20]);
	});

	it("arrives exactly at the end", () => {
		const out = emptyFrame(3);
		expect(tween(from, to, delays, 1000, LINEAR, out)).toBe(true);
		expect([...out.positions.slice(0, 4)]).toEqual([100, 50, 20, 30]);
		expect([...out.alpha]).toEqual([1, 1, 0]);
	});

	it("starts later days later", () => {
		const timing: Timing = { duration: 1000, stagger: 500, ease: (t) => t };
		const out = emptyFrame(2);
		tween(marks([0, 0, 0, 0]), marks([100, 0, 100, 0]), Float32Array.of(0, 1), 250, timing, out);
		expect(out.positions[0]).toBeCloseTo(50);
		expect(out.positions[2]).toBe(0);
		expect(
			tween(marks([0, 0]), marks([1, 0]), Float32Array.of(1), 999, timing, emptyFrame(1)),
		).toBe(false);
	});
});

describe("easing and delays", () => {
	it("solves the design's curve", () => {
		expect(EASE(0)).toBe(0);
		expect(EASE(1)).toBe(1);
		expect(EASE(0.5)).toBeGreaterThan(0.85);
		const linear = cubicBezier(1 / 3, 1 / 3, 2 / 3, 2 / 3);
		expect(linear(0.3)).toBeCloseTo(0.3, 4);
		let last = 0;
		for (let x = 0.05; x < 1; x += 0.05) {
			expect(EASE(x)).toBeGreaterThanOrEqual(last);
			last = EASE(x);
		}
	});

	it("samples the curve closely enough to draw with", () => {
		const table = tabulate(EASE, 512);
		for (let x = 0; x <= 1; x += 0.01) expect(Math.abs(table(x) - EASE(x))).toBeLessThan(1e-3);
		expect(MARKS.ease(0)).toBe(0);
		expect(MARKS.ease(1)).toBe(1);
	});

	it("spreads the first to the last day over 0 to 1", () => {
		expect([...dateDelays(Int32Array.of(10, 10, 15, 20))]).toEqual([0, 0, 0.5, 1]);
		expect([...dateDelays(Int32Array.of(7, 7))]).toEqual([0, 0]);
	});
});
