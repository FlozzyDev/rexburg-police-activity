import { describe, expect, it } from "vitest";
import { hasWebGL, MIN_WIDTH, raiseOffered } from "./gate";
import { clampView, dragView, FLAT, keyView, LIMITS, mixView, pinchView, RAISED } from "./orbit";
import { frontLabels, pickColumn, uncollided } from "./overlay";
import type { Column } from "./skyline";

describe("orbit", () => {
	it("never goes under the floor or past the turning limits", () => {
		let v = RAISED;
		for (let i = 0; i < 200; i++) v = dragView(v, 0, -50);
		expect(v.tilt).toBe(LIMITS.tilt[1]);
		expect(v.tilt).toBeLessThan(Math.PI / 2);
		for (let i = 0; i < 200; i++) v = dragView(v, 0, 50);
		expect(v.tilt).toBe(0);
		for (let i = 0; i < 200; i++) v = dragView(v, 80, 0);
		expect(v.azimuth).toBe(LIMITS.azimuth[0]);
		for (let i = 0; i < 50; i++) v = pinchView(v, 2);
		expect(v.zoom).toBe(LIMITS.zoom[1]);
		expect(clampView({ azimuth: 9, tilt: -1, zoom: 0 })).toEqual({
			azimuth: LIMITS.azimuth[1],
			tilt: 0,
			zoom: LIMITS.zoom[0],
		});
	});

	it("turns and tips by arrow key, zooms by + and -, and ignores other keys", () => {
		const left = keyView(RAISED, "ArrowLeft");
		expect(left?.azimuth).toBeGreaterThan(RAISED.azimuth);
		expect(keyView(RAISED, "ArrowUp")?.tilt).toBeGreaterThan(RAISED.tilt);
		expect(keyView(RAISED, "+")?.zoom).toBeGreaterThan(1);
		expect(keyView(RAISED, "-")?.zoom).toBeLessThan(1);
		expect(keyView(RAISED, "Enter")).toBeNull();
	});

	it("mixes from flat to raised", () => {
		expect(mixView(FLAT, RAISED, 0)).toEqual(FLAT);
		expect(mixView(FLAT, RAISED, 1)).toEqual(RAISED);
		expect(mixView(FLAT, RAISED, 0.5).tilt).toBeCloseTo(RAISED.tilt / 2, 6);
	});
});

describe("when the raised view is offered", () => {
	const ok = { reducedMotion: false, webgl: true, width: 1000 };

	it("only with motion allowed, WebGL present and at least 600px", () => {
		expect(raiseOffered(ok)).toBe(true);
		expect(raiseOffered({ ...ok, reducedMotion: true })).toBe(false);
		expect(raiseOffered({ ...ok, webgl: false })).toBe(false);
		expect(raiseOffered({ ...ok, width: MIN_WIDTH - 1 })).toBe(false);
		expect(raiseOffered({ ...ok, width: MIN_WIDTH })).toBe(true);
	});

	it("finds WebGL by its constructors, without making a context", () => {
		expect(hasWebGL({})).toBe(false);
		expect(hasWebGL({ WebGLRenderingContext: class {} })).toBe(true);
		expect(hasWebGL({ WebGL2RenderingContext: class {} })).toBe(true);
	});
});

describe("labels and picking", () => {
	it("keeps the first of two labels that meet, and none past the edge", () => {
		const view = { width: 100, height: 50 };
		const shown = uncollided(
			[
				{ x: 0, y: 0, width: 30, height: 10 },
				{ x: 20, y: 5, width: 30, height: 10 },
				{ x: 40, y: 0, width: 30, height: 10 },
				{ x: 90, y: 0, width: 30, height: 10 },
			],
			view,
		);
		expect(shown).toEqual([true, false, true, false]);
	});

	const column = (x: number, count: number): Column => ({
		date: `2024-01-0${x}`,
		count,
		x: x * 10,
		z: 0,
		width: 8,
		depth: 8,
		first: 0,
	});

	it("picks the nearest column a ray passes through, by its height", () => {
		const columns = [column(1, 2), column(2, 10)];
		const down = { x: 0, y: -1, z: 1e-9 };
		expect(pickColumn({ x: 14, y: 100, z: 4 }, down, columns, 1)).toBe(0);
		expect(pickColumn({ x: 24, y: 100, z: 4 }, down, columns, 1)).toBe(1);
		expect(pickColumn({ x: 19, y: 100, z: 4 }, down, columns, 1)).toBe(-1);
		// Level with the floor, looking along x: the low column is passed over at height 5.
		const along = { x: 1, y: 1e-9, z: 1e-9 };
		expect(pickColumn({ x: 0, y: 5, z: 4 }, along, columns, 1)).toBe(1);
		expect(pickColumn({ x: 0, y: 1, z: 4 }, along, columns, 1)).toBe(0);
	});

	it("moves a row's month names from behind its columns to its front edge", () => {
		const columns = [column(1, 3), { ...column(2, 4), z: 40 }, { ...column(3, 1), z: 200 }];
		const labels = [
			{ text: "JAN", x: 10, y: -5, kind: "month" as const, align: "start" as const },
			{ text: "JUL", x: 30, y: 150, kind: "month" as const, align: "start" as const },
			{ text: "M", x: 0, y: 20, kind: "weekday" as const, align: "start" as const },
		];
		const moved = frontLabels(labels, columns, 18);
		expect(moved.map((l) => l.y)).toEqual([48 + 9, 208 + 9, 20]);
	});
});
