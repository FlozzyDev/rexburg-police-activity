import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import type { ReportRecord } from "../ingest/types";
import { buildMeta, buildMonth, buildOverview, buildStatus } from "./snapshots";
import { replaceMonths, upsertSourceFile } from "./store";

const db = env.DB;

// Made-up rows: December 2023, November and December 2024, nothing in 2025, then October,
// November and a partial December 2026.
const ROWS: [string, string, number][] = [
	["2023-12-15", "THEFT", 1],
	["2024-11-05", "THEFT", 2],
	["2024-11-20", "PUBLIC SERVICE", 1],
	["2024-12-01", "TRAFFIC ACCIDENT", 1],
	["2026-10-01", "THEFT", 1],
	["2026-10-02", "FRAUD", 2],
	["2026-10-15", "PUBLIC SERVICE", 1],
	["2026-10-20", "ALARM", 1],
	["2026-10-21", "DUI", 1],
	["2026-10-31", "ASSAULT", 1],
	["2026-11-02", "THEFT", 2],
	["2026-11-02", "PUBLIC SERVICE", 1],
	["2026-11-03", "THEFT", 1],
	["2026-11-10", "PUBLIC SERVICE", 2],
	["2026-11-10", "SUSPICIOUS", 1],
	["2026-11-29", "MEDICAL", 1],
	["2026-11-30", "THEFT", 1],
	["2026-11-30", "DUI", 1],
	["2026-12-01", "THEFT", 1],
	["2026-12-05", "ALARM", 1],
];

async function load(rows: [string, string, number][]) {
	const months = new Map<string, ReportRecord[]>();
	for (const [date, classification, n] of rows)
		for (let i = 0; i < n; i++) {
			const month = date.slice(0, 7);
			months.set(month, [...(months.get(month) ?? []), { date, classification, synopsis: "x" }]);
		}
	await replaceMonths(db, { name: "made-up.pdf", created: null }, months);
}

const groups = (counts: Partial<Record<string, number>>) =>
	["service", "traffic", "property", "disturbances", "welfare", "people", "other"].map((group) => ({
		group,
		count: counts[group] ?? 0,
	}));

const weekdays = (counts: number[]) => counts.map((count, weekday) => ({ weekday, count }));

describe("builders", () => {
	beforeEach(async () => {
		await load(ROWS);
	});

	it("meta counts everything and lists only months with records", async () => {
		const meta = await buildMeta(db);
		expect(meta.firstDate).toBe("2023-12-15");
		expect(meta.lastDate).toBe("2026-12-05");
		expect(meta.total).toBe(24);
		expect(meta.groups.map((g) => [g.id, g.count])).toEqual([
			["service", 8],
			["traffic", 3],
			["property", 11],
			["disturbances", 0],
			["welfare", 1],
			["people", 1],
			["other", 0],
		]);
		expect(meta.groups[0]?.name).toBe("Service and assistance");
		expect(meta.classifications.slice(0, 3)).toEqual([
			{ classification: "THEFT", group: "property", count: 9 },
			{ classification: "PUBLIC SERVICE", group: "service", count: 5 },
			{ classification: "ALARM", group: "service", count: 2 },
		]);
		expect(meta.months).toEqual([
			{ month: "2023-12", count: 1 },
			{ month: "2024-11", count: 3 },
			{ month: "2024-12", count: 1 },
			{ month: "2026-10", count: 7 },
			{ month: "2026-11", count: 10 },
			{ month: "2026-12", count: 2 },
		]);
	});

	it("overview splits the partial month from the latest complete one", async () => {
		const o = await buildOverview(db);
		expect(o).not.toBeNull();
		if (!o) return;
		expect(o.latestMonth).toEqual({ month: "2026-11", count: 10 });
		expect(o.currentMonth).toEqual({
			month: "2026-12",
			count: 2,
			partial: true,
			through: "2026-12-05",
		});
		expect(o.latestYear).toEqual({ year: "2026", count: 19, partial: true, through: "2026-12-05" });
		expect(o.recent).toEqual({
			from: "2023-12",
			to: "2026-12",
			byGroup: groups({ service: 8, traffic: 3, property: 11, welfare: 1, people: 1 }),
		});
		expect(o.byWeekday).toEqual(weekdays([2, 5, 8, 2, 2, 3, 2]));
	});

	it("overview gives null, never zero, for the missing year and months", async () => {
		const o = await buildOverview(db);
		expect(o?.previousYear).toBeNull();
		expect(o?.sameMonthLastYear).toBeNull();
		expect(o?.byMonth).toHaveLength(37);
		expect(o?.byMonth[0]).toEqual({ month: "2023-12", count: 1 });
		expect(o?.byMonth.find((m) => m.month === "2025-11")).toEqual({
			month: "2025-11",
			count: null,
		});
		expect(o?.byMonth.filter((m) => m.count !== null)).toHaveLength(6);
		expect(o?.byMonth.at(-1)).toEqual({ month: "2026-12", count: 2 });
	});

	it("overview compares with the year before when it has records", async () => {
		await db.prepare("DELETE FROM records").run();
		await load([
			["2025-11-30", "THEFT", 4],
			["2025-12-31", "THEFT", 1],
			["2026-11-30", "THEFT", 2],
		]);
		const o = await buildOverview(db);
		expect(o?.currentMonth).toBeNull();
		expect(o?.latestMonth).toEqual({ month: "2026-11", count: 2 });
		expect(o?.sameMonthLastYear).toEqual({ month: "2025-11", count: 4 });
		// 2026 runs to 30 November, so 2025 counts to 30 November too: the 31 December row is left out.
		expect(o?.previousYear).toEqual({ year: "2025", count: 4, through: "2025-11-30" });
		expect(o?.latestYear).toMatchObject({ year: "2026", count: 2, partial: true });
	});

	it("overview compares a whole year with the whole year before", async () => {
		await db.prepare("DELETE FROM records").run();
		await load([
			["2025-06-01", "THEFT", 3],
			["2025-12-31", "THEFT", 1],
			["2026-12-31", "THEFT", 2],
		]);
		const o = await buildOverview(db);
		expect(o?.latestYear).toEqual({
			year: "2026",
			count: 2,
			partial: false,
			through: "2026-12-31",
		});
		expect(o?.previousYear).toEqual({ year: "2025", count: 4, through: null });
		expect(o?.currentMonth).toBeNull();
		expect(o?.latestMonth).toEqual({ month: "2026-12", count: 2 });
		expect(o?.sameMonthLastYear).toEqual({ month: "2025-12", count: 1 });
	});

	it("overview never sets the partial month beside a whole one", async () => {
		const o = await buildOverview(db);
		// The partial December 2026 stands alone; the year-ago comparison is for November.
		expect(o?.currentMonth?.month).toBe("2026-12");
		expect(o?.latestMonth?.month).toBe("2026-11");
		expect(Object.keys(o?.currentMonth ?? {}).sort()).toEqual(
			["count", "month", "partial", "through"].sort(),
		);
	});

	it("overview takes the group mix from the twelve latest months with records", async () => {
		const rows: [string, string, number][] = [];
		for (let m = 1; m <= 12; m++)
			rows.push([`2023-${String(m).padStart(2, "0")}-28`, m === 1 ? "THEFT" : "DUI", 1]);
		await load(rows);
		const o = await buildOverview(db);
		// 17 months now have records, 2023-12 has one DUI instead of a THEFT, and 2023-01 to 2023-05 drop out.
		expect(o?.recent.from).toBe("2023-06");
		expect(o?.recent.byGroup).toEqual(
			groups({ service: 8, traffic: 10, property: 10, welfare: 1, people: 1 }),
		);
	});

	it("a month: totals, days, busiest day and changes from the month before", async () => {
		const m = await buildMonth(db, "2026-11");
		expect(m).not.toBeNull();
		if (!m) return;
		expect(m.total).toBe(10);
		expect(m.partial).toBe(false);
		expect(m.through).toBe("2026-11-30");
		expect(m.byGroup).toEqual(groups({ service: 4, traffic: 1, property: 4, welfare: 1 }));
		expect(m.topClassifications).toEqual([
			{ classification: "THEFT", group: "property", count: 4 },
			{ classification: "PUBLIC SERVICE", group: "service", count: 3 },
			{ classification: "DUI", group: "traffic", count: 1 },
			{ classification: "MEDICAL", group: "welfare", count: 1 },
			{ classification: "SUSPICIOUS", group: "service", count: 1 },
		]);
		expect(m.byWeekday).toEqual(weekdays([1, 5, 4, 0, 0, 0, 0]));
		expect(m.byDay).toHaveLength(30);
		expect(m.byDay.reduce((s, d) => s + d.count, 0)).toBe(10);
		expect(m.byDay[1]).toEqual({ date: "2026-11-02", count: 3 });
		expect(m.byDay[3]).toEqual({ date: "2026-11-04", count: 0 });
		// 2 November and 10 November both have 3; the earlier wins.
		expect(m.busiestDay).toEqual({ date: "2026-11-02", count: 3 });
		expect(m.previousMonth).toEqual({
			month: "2026-10",
			throughDay: null,
			total: 7,
			change: 3,
			rises: [
				{ classification: "THEFT", group: "property", count: 4, previous: 1, change: 3 },
				{ classification: "PUBLIC SERVICE", group: "service", count: 3, previous: 1, change: 2 },
				{ classification: "MEDICAL", group: "welfare", count: 1, previous: 0, change: 1 },
			],
			falls: [
				{ classification: "FRAUD", group: "property", count: 0, previous: 2, change: -2 },
				{ classification: "ALARM", group: "service", count: 0, previous: 1, change: -1 },
				{ classification: "ASSAULT", group: "people", count: 0, previous: 1, change: -1 },
			],
		});
		expect(m.sameMonthLastYear).toBeNull();
	});

	it("the latest month is partial and its days stop at its last record", async () => {
		const m = await buildMonth(db, "2026-12");
		expect(m?.partial).toBe(true);
		expect(m?.through).toBe("2026-12-05");
		expect(m?.byDay.map((d) => d.count)).toEqual([1, 0, 0, 0, 1]);
	});

	it("a partial month is compared with the same days of the month before", async () => {
		const m = await buildMonth(db, "2026-12");
		// 1 to 5 November: THEFT 2 and PUBLIC SERVICE 1 on the 2nd, THEFT 1 on the 3rd.
		expect(m?.previousMonth).toEqual({
			month: "2026-11",
			throughDay: 5,
			total: 4,
			change: -2,
			rises: [{ classification: "ALARM", group: "service", count: 1, previous: 0, change: 1 }],
			falls: [
				{ classification: "THEFT", group: "property", count: 1, previous: 3, change: -2 },
				{ classification: "PUBLIC SERVICE", group: "service", count: 0, previous: 1, change: -1 },
			],
		});
	});

	it("a partial month is compared with the same days a year before", async () => {
		await db.prepare("DELETE FROM records").run();
		await load([
			["2025-12-03", "THEFT", 2],
			["2025-12-04", "ALARM", 1],
			["2025-12-20", "THEFT", 5],
			["2026-12-04", "THEFT", 1],
		]);
		const m = await buildMonth(db, "2026-12");
		expect(m?.partial).toBe(true);
		expect(m?.sameMonthLastYear).toEqual({
			month: "2025-12",
			throughDay: 4,
			total: 3,
			change: -2,
		});
		expect(m?.previousMonth).toBeNull();
		// The whole of December 2025 is still counted on its own page.
		expect((await buildMonth(db, "2025-12"))?.total).toBe(8);
	});

	it("an earlier month that ends early is not partial", async () => {
		const m = await buildMonth(db, "2024-11");
		expect(m?.partial).toBe(false);
		expect(m?.through).toBe("2024-11-20");
		expect(m?.byDay).toHaveLength(30);
		expect(m?.previousMonth).toBeNull();
		expect(m?.sameMonthLastYear).toBeNull();
	});

	it("compares a month with the same month a year before", async () => {
		const m = await buildMonth(db, "2024-12");
		expect(m?.byDay).toHaveLength(31);
		expect(m?.sameMonthLastYear).toEqual({
			month: "2023-12",
			throughDay: null,
			total: 1,
			change: 0,
		});
		expect(m?.previousMonth).toMatchObject({ month: "2024-11", total: 3, change: -2 });
	});

	it("a month without records is null", async () => {
		expect(await buildMonth(db, "2025-06")).toBeNull();
	});

	it("there is no overview without records", async () => {
		await db.prepare("DELETE FROM records").run();
		expect(await buildOverview(db)).toBeNull();
	});
});

describe("buildStatus", () => {
	it("serves each file's header range, the dates its rows run between and its new classifications", async () => {
		await upsertSourceFile(db, {
			url: "https://example.test/2025.pdf",
			label: "2025 Daily Activity Report",
			etag: null,
			lastModified: null,
			sha256: "aa",
			created: "2026-03-17T08:00:00-06:00",
			rangeFrom: "2026-01-01",
			rangeTo: "2026-12-31",
			statedTotal: 827,
			firstDate: "2026-01-01",
			lastDate: "2026-03-16",
			newClassifications: [{ name: "PARKING COMPLAINT", rows: 4, uncertain: false }],
			possibleClassifications: [{ name: "PROPERTY CRIMES", rows: 3 }],
			markedDuplicates: 0,
			r2Key: "reports/aa.pdf",
			firstSeen: "2026-12-16T12:00:00Z",
			lastChecked: "2026-12-16T12:00:00Z",
			status: "ok",
		});
		const status = await buildStatus(db);
		expect(status.files).toEqual([
			{
				label: "2025 Daily Activity Report",
				url: "https://example.test/2025.pdf",
				from: "2026-01-01",
				to: "2026-12-31",
				firstDate: "2026-01-01",
				lastDate: "2026-03-16",
				newClassifications: [{ name: "PARKING COMPLAINT", rows: 4, uncertain: false }],
				possibleClassifications: [{ name: "PROPERTY CRIMES", rows: 3 }],
				markedDuplicates: 0,
				statedTotal: 827,
				status: "ok",
				lastRead: "2026-12-16T12:00:00Z",
			},
		]);
	});
});
