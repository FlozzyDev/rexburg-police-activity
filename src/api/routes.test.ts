import { env, exports } from "cloudflare:workers";
import { beforeEach, expect, it } from "vitest";
import { loadSample, SAMPLE } from "../../test/sample-records";
import { clearSnapshots } from "../db/snapshots";
import { logRun } from "../db/store";
import { groupOf } from "../ingest/groups";
import type {
	MetaResponse,
	MonthResponse,
	OverviewResponse,
	StatusResponse,
	YearData,
} from "./types";

const get = (path: string, init?: RequestInit) =>
	exports.default.fetch(`http://app.test${path}`, init);

beforeEach(async () => {
	await loadSample(env.DB);
});

const snapshotKeys = async () =>
	(
		await env.DB.prepare("SELECT key FROM snapshots ORDER BY key").all<{ key: string }>()
	).results.map((r) => r.key);

it("answers meta, overview and a month, storing each", async () => {
	await env.DB.prepare(
		"INSERT INTO ingest_runs (started, finished, outcome, file_url) VALUES ('2026-12-14T14:00:00Z', '2026-12-14T14:00:01Z', 'nothing new', NULL)",
	).run();
	const meta = (await (await get("/api/meta")).json()) as MetaResponse;
	expect(meta.total).toBe(SAMPLE.length);
	expect(meta.months.map((m) => m.month)).toEqual(["2025-12", "2026-01", "2026-03"]);
	expect(meta.lastChecked).toBe("2026-12-14T14:00:00Z");
	expect(meta.lastUpdated).toBeNull();

	const overview = (await (await get("/api/overview")).json()) as OverviewResponse;
	expect(overview.latestMonth?.month).toBe("2026-03");
	expect(overview.currentMonth).toBeNull();

	const res = await get("/api/months/2026-01");
	expect(res.status).toBe(200);
	const month = (await res.json()) as MonthResponse;
	expect(month.total).toBe(SAMPLE.filter((r) => r.date.startsWith("2026-01")).length);
	expect(month.previousMonth?.month).toBe("2025-12");
	expect(await snapshotKeys()).toEqual(["meta", "month:2026-01", "overview"]);
});

it("answers a malformed month with 400 and a month without records with 404, storing neither", async () => {
	for (const month of ["2026-1", "2026-13", "latest", "2026-01-01"])
		expect((await get(`/api/months/${month}`)).status, month).toBe(400);
	const res = await get("/api/months/2026-02");
	expect(res.status).toBe(404);
	expect(((await res.json()) as { error: string }).error).toContain("2026-02");
	expect(await snapshotKeys()).toEqual([]);
});

it("dates meta's last update from the newest report when no ingest has run", async () => {
	const file = (url: string, created: string, status: string) =>
		env.DB.prepare(
			"INSERT INTO source_files (url, label, created, first_seen, last_checked, status) VALUES (?1, ?1, ?2, 'x', 'x', ?3)",
		)
			.bind(url, created, status)
			.run();
	await file("a", "2026-11-02T08:06:05-07:00", "ok");
	await file("b", "2026-12-01T07:48:35-07:00", "ok");
	await file("c", "2026-12-15T09:00:00-07:00", "refused");
	const meta = (await (await get("/api/meta")).json()) as MetaResponse;
	expect(meta.lastUpdated).toBe("2026-12-01T07:48:35-07:00");

	await env.DB.prepare(
		"INSERT INTO ingest_runs (started, finished, outcome, file_url) VALUES ('2026-12-16T14:00:00Z', '2026-12-16T14:00:09Z', 'ok', 'b')",
	).run();
	const after = (await (await get("/api/meta")).json()) as MetaResponse;
	expect(after.lastUpdated).toBe("2026-12-16T14:00:09Z");
});

// A year as the records table holds it, grouped by month, each in date then id order.
async function storedYear(year: string): Promise<YearData> {
	const { results } = await env.DB.prepare(
		`SELECT id, date, classification, group_id AS "group", synopsis FROM records
WHERE date LIKE ?1 ORDER BY date, id`,
	)
		.bind(`${year}-%`)
		.all<YearData["months"][number]["reports"][number]>();
	const months = new Map<string, typeof results>();
	for (const r of results)
		months.set(r.date.slice(0, 7), [...(months.get(r.date.slice(0, 7)) ?? []), r]);
	return { year, months: [...months].map(([month, reports]) => ({ month, reports })) };
}

it("gives a year's reports by month, in date then id order, storing one document a month", async () => {
	const res = await get("/api/data/2026");
	expect(res.status).toBe(200);
	expect(res.headers.get("Content-Type")).toContain("application/json");
	const body = (await res.json()) as YearData;
	expect(body.months.map((m) => m.month)).toEqual(["2026-01", "2026-03"]);
	expect(body.months.flatMap((m) => m.reports)).toHaveLength(
		SAMPLE.filter((r) => r.date.startsWith("2026")).length,
	);
	expect(Object.keys(body.months[0]?.reports[0] ?? {}).sort()).toEqual(
		["classification", "date", "group", "id", "synopsis"].sort(),
	);
	expect(body).toEqual(await storedYear("2026"));
	expect(body.months[0]?.reports.every((r) => r.group === groupOf(r.classification))).toBe(true);
	expect(await snapshotKeys()).toEqual(["data:2026-00", "data:2026-01", "data:2026-03"]);
	expect(
		((await (await get("/api/data/2025")).json()) as YearData).months.map((m) => m.month),
	).toEqual(["2025-12"]);
});

it("serves the stored text as it is until the data changes", async () => {
	await clearSnapshots(env.DB, "2026-12-16T00:00:00.000Z");
	await get("/api/data/2026");
	await env.DB.prepare("UPDATE snapshots SET json = ?1 WHERE key = 'data:2026-03'")
		.bind(JSON.stringify({ month: "2026-03", reports: [] }))
		.run();
	const doctored = (await (await get("/api/data/2026")).json()) as YearData;
	expect(doctored.months[1]).toEqual({ month: "2026-03", reports: [] });

	await clearSnapshots(env.DB, "2026-12-17T00:00:00.000Z");
	expect(await (await get("/api/data/2026")).json()).toEqual(await storedYear("2026"));
});

it("tags a year with the time the data changed and answers 304 when it has not", async () => {
	await clearSnapshots(env.DB, "2026-12-16T00:00:00.000Z");
	const first = await get("/api/data/2026");
	const etag = first.headers.get("ETag");
	expect(etag).toBe('"2026-12-16T00:00:00.000Z"');
	const again = await get("/api/data/2026", { headers: { "If-None-Match": etag ?? "" } });
	expect(again.status).toBe(304);
	expect(await again.text()).toBe("");
	// Cloudflare weakens the tag when it compresses; a list and * match too.
	for (const sent of [`W/${etag}`, `"other", W/${etag}`, "*"])
		expect((await get("/api/data/2026", { headers: { "If-None-Match": sent } })).status, sent).toBe(
			304,
		);
	expect((await get("/api/data/2026", { headers: { "If-None-Match": '"other"' } })).status).toBe(
		200,
	);

	await clearSnapshots(env.DB, "2026-12-17T00:00:00.000Z");
	const changed = await get("/api/data/2026", { headers: { "If-None-Match": etag ?? "" } });
	expect(changed.status).toBe(200);
	expect(changed.headers.get("ETag")).toBe('"2026-12-17T00:00:00.000Z"');
});

it("answers a year with no records with 404 and a malformed year with 400, storing nothing", async () => {
	for (const year of ["2024", "2027", "0000", "9999"]) {
		const res = await get(`/api/data/${year}`);
		expect(res.status, year).toBe(404);
		expect(await res.json()).toEqual({ error: `There are no records for ${year}.` });
	}
	for (const year of ["26", "20266", "latest", "2026-01"])
		expect((await get(`/api/data/${year}`)).status, year).toBe(400);
	expect(await snapshotKeys()).toEqual([]);
});

it("caches successful responses for five minutes and never caches errors", async () => {
	for (const path of ["/api/meta", "/api/overview", "/api/months/2026-01", "/api/data/2026"])
		expect((await get(path)).headers.get("Cache-Control"), path).toBe("public, max-age=300");
	for (const path of ["/api/data/2024", "/api/months/2026-02", "/api/months/bad"])
		expect((await get(path)).headers.get("Cache-Control"), path).toBe("no-store");
	expect((await get("/api/health")).headers.get("Cache-Control")).not.toBe("public, max-age=300");
});

it("stores a year that has a months row but no records, and answers 404 without rebuilding", async () => {
	await env.DB.prepare(
		"INSERT INTO months (month, source_file, source_created) VALUES ('2023-05', 'x.pdf', NULL)",
	).run();
	expect((await get("/api/data/2023")).status).toBe(404);
	expect(await snapshotKeys()).toEqual(["data:2023-00"]);
	await env.DB.prepare(
		"INSERT INTO records (id, date, month, classification, group_id, synopsis, source_file) VALUES ('late', '2023-05-01', '2023-05', 'THEFT', 'property', 'x', 'x.pdf')",
	).run();
	// Still the stored answer: only a change of the data rebuilds it.
	expect((await get("/api/data/2023")).status).toBe(404);
});

it("serves the status as a stored document, rebuilt after a check or an ingest", async () => {
	const status = async () => (await (await get("/api/status")).json()) as StatusResponse;
	expect((await status()).lastCheck).toBeNull();
	expect(await snapshotKeys()).toContain("status");
	await env.DB.prepare("UPDATE snapshots SET json = ?1 WHERE key = 'status'")
		.bind(JSON.stringify({ lastCheck: "doctored", lastIngest: null, files: [] }))
		.run();
	expect((await status()).lastCheck).toBe("doctored");

	await logRun(env.DB, {
		started: "2026-12-14T14:00:00Z",
		finished: "2026-12-14T14:00:01Z",
		fileUrl: null,
		outcome: "nothing new",
		added: 0,
		removed: 0,
		problems: [],
		notes: [],
	});
	expect((await status()).lastCheck).toBe("2026-12-14T14:00:00Z");
});
