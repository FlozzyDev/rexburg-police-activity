import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { loadSample, SAMPLE } from "../../test/sample-records";
import { GROUPS, groupOf } from "../ingest/groups";
import type { ReportRecord } from "../ingest/types";
import { summarise } from "./queries";

const db = env.DB;

beforeEach(async () => {
	await loadSample(db);
});

function expected(keep: (r: ReportRecord) => boolean): number {
	return SAMPLE.filter(keep).length;
}

describe("summarise", () => {
	it("has every group in plan order and every weekday, even at zero", async () => {
		const summary = await summarise(db);
		expect(summary.byGroup.map((g) => g.group)).toEqual(GROUPS.map((g) => g.id));
		expect(summary.byGroup.find((g) => g.group === "welfare")?.count).toBe(0);
		expect(summary.byGroup.find((g) => g.group === "property")?.count).toBe(
			expected((r) => groupOf(r.classification) === "property"),
		);
		expect(summary.byWeekday.map((w) => w.weekday)).toEqual([0, 1, 2, 3, 4, 5, 6]);
	});

	it("fills months with no records between the first and last month", async () => {
		const summary = await summarise(db);
		expect(summary.byMonth).toEqual([
			{ month: "2025-12", count: expected((r) => r.date.startsWith("2025-12")) },
			{ month: "2026-01", count: expected((r) => r.date.startsWith("2026-01")) },
			{ month: "2026-02", count: 0 },
			{ month: "2026-03", count: expected((r) => r.date.startsWith("2026-03")) },
		]);
	});

	it("counts weekdays from the date, with Sunday as 0", async () => {
		const summary = await summarise(db);
		// The test may use Date: it only names the weekday of each sample date.
		const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
		expect(weekday("2026-01-01")).toBe(4);
		expect(summary.byWeekday).toEqual(
			[0, 1, 2, 3, 4, 5, 6].map((d) => ({
				weekday: d,
				count: expected((r) => weekday(r.date) === d),
			})),
		);
	});

	it("lists classifications with their group, most first", async () => {
		const summary = await summarise(db);
		expect(summary.byClassification).toContainEqual({
			classification: "",
			group: "other",
			count: expected((r) => r.classification === ""),
		});
		const counts = summary.byClassification.map((c) => c.count);
		expect(counts).toEqual([...counts].sort((a, b) => b - a));
	});

	it("is empty but complete when there are no records", async () => {
		await db.prepare("DELETE FROM records").run();
		const summary = await summarise(db);
		expect(summary.total).toBe(0);
		expect(summary.byMonth).toEqual([]);
		expect(summary.byClassification).toEqual([]);
		expect(summary.byGroup).toHaveLength(GROUPS.length);
		expect(summary.byWeekday).toHaveLength(7);
	});
});
