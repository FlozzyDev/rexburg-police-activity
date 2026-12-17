import { describe, expect, it } from "vitest";
import { layout } from "./layouts";
import { made } from "./made-reports";
import { buildIndex, pickAt, stepDay, stepReport } from "./pick";

const N = Number.NaN;
// Four marks of 4px: two side by side, one far away, one without a place.
const positions = Float32Array.of(10, 10, 15, 10, 200, 120, N, N);

describe("pickAt", () => {
	const index = buildIndex(positions, new Float32Array(4).fill(4), 16);

	it("finds the mark under the point", () => {
		expect(pickAt(index, 11, 11, 5)).toBe(0);
		expect(pickAt(index, 17, 12, 5)).toBe(1);
		expect(pickAt(index, 202, 121, 5)).toBe(2);
	});

	it("takes the nearest within reach, and nothing past it", () => {
		expect(pickAt(index, 14.8, 12, 5)).toBe(1);
		expect(pickAt(index, 14.2, 12, 5)).toBe(0);
		expect(pickAt(index, 10, 22, 5)).toBe(-1);
		expect(pickAt(index, 10, 18, 5)).toBe(0);
		expect(pickAt(index, -50, -50, 5)).toBe(-1);
	});

	it("looks at a few cells, not every mark", () => {
		const many = new Float32Array(20000 * 2);
		for (let i = 0; i < 20000; i++) {
			many[2 * i] = (i % 200) * 5;
			many[2 * i + 1] = Math.floor(i / 200) * 5;
		}
		const big = buildIndex(many, new Float32Array(20000).fill(4), 16);
		const longest = Math.max(
			...Array.from(
				{ length: big.starts.length - 1 },
				(_, g) => (big.starts[g + 1] ?? 0) - (big.starts[g] ?? 0),
			),
		);
		expect(longest).toBeLessThanOrEqual(16);
		expect(pickAt(big, 5 * 37 + 1, 5 * 12 + 1, 4)).toBe(12 * 200 + 37);
	});
});

describe("picking on a busy day", () => {
	it("finds the small mark under the pointer, not a neighbour", () => {
		const rows = made("2024-01-01", "2024-03-31", (n) => (n === 40 ? 40 : 10));
		const p = layout(
			rows,
			{ width: 1200, height: 900 },
			{ name: "wall" },
			{ lineHeight: 18, charWidth: 7.2 },
		);
		const busy = rows.flatMap((r, i) => (r.date === "2024-02-10" ? [i] : []));
		const index = buildIndex(p.positions, p.sizes, 16);
		let missed = 0;
		for (const i of busy) {
			const s = p.sizes[i] as number;
			expect(s).toBeLessThan(p.size);
			const x = (p.positions[2 * i] as number) + s / 2;
			const y = (p.positions[2 * i + 1] as number) + s / 2;
			if (pickAt(index, x, y, 5) !== i) missed++;
		}
		expect(missed).toBe(0);
	});
});

describe("keyboard steps", () => {
	const p = Float32Array.of(0, 0, N, N, 5, 0, 10, 0, 15, 0, 20, 0);
	const dates = [
		"2024-01-01",
		"2024-01-01",
		"2024-01-01",
		"2024-01-02",
		"2024-01-03",
		"2024-01-03",
	];

	it("moves by report, over reports without a mark", () => {
		expect(stepReport(p, -1, 1)).toBe(0);
		expect(stepReport(p, 0, 1)).toBe(2);
		expect(stepReport(p, 2, -1)).toBe(0);
		expect(stepReport(p, 5, 1)).toBe(5);
		expect(stepReport(p, -1, -1)).toBe(5);
	});

	it("moves to the first report of the next or previous day", () => {
		expect(stepDay(p, dates, 0, 1)).toBe(3);
		expect(stepDay(p, dates, 3, 1)).toBe(4);
		expect(stepDay(p, dates, 5, -1)).toBe(3);
		expect(stepDay(p, dates, 3, -1)).toBe(0);
		expect(stepDay(p, dates, 2, -1)).toBe(2);
		expect(stepDay(p, dates, 4, 1)).toBe(4);
	});
});
