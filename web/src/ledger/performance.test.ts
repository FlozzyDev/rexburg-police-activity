import { expect, it } from "vitest";
import { type LayoutSpec, layout, reportDays } from "./layouts";
import { made } from "./made-reports";
import { dateDelays, emptyFrame, MARKS, tween } from "./tween";

// About twenty thousand reports: three years at eighteen a day.
const reports = made("2024-01-01", "2026-12-31", (n) => 12 + (n % 13));
const M = { lineHeight: 18, charWidth: 7.2 };
const PHONE = { width: 342, height: 640 };
const SPECS: LayoutSpec[] = [
	{ name: "wall" },
	{ name: "weekdays" },
	{ name: "months" },
	{ name: "groups" },
];

function fastest(times: number, run: () => void): number {
	let best = Number.POSITIVE_INFINITY;
	for (let k = 0; k < times; k++) {
		const start = performance.now();
		run();
		best = Math.min(best, performance.now() - start);
	}
	return best;
}

it("lays out 20,000 reports in under 30 ms", () => {
	expect(reports.length).toBeGreaterThan(19000);
	const days = reportDays(reports);
	for (const spec of SPECS) {
		expect(fastest(5, () => layout(reports, PHONE, spec, M, days))).toBeLessThan(30);
	}
});

it("works out one frame of a move in under 4 ms", () => {
	const days = reportDays(reports);
	const from = layout(reports, PHONE, { name: "wall" }, M, days);
	const to = layout(reports, PHONE, { name: "groups" }, M, days);
	const delays = dateDelays(days);
	const frame = emptyFrame(reports.length);
	expect(fastest(10, () => tween(from, to, delays, 400, MARKS, frame))).toBeLessThan(4);
});
