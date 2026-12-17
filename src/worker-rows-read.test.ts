import { env } from "cloudflare:workers";
import { beforeEach, expect, it } from "vitest";
import { loadSample } from "../test/sample-records";
import { clearSnapshots } from "./db/snapshots";
import { logRun, replaceMonths, upsertSourceFile } from "./db/store";
import worker from "./worker";

const MAX_ROWS = 20;

// Wraps a D1 database and adds up meta.rows_read for every statement it runs.
function counting(db: D1Database) {
	const read = { rows: 0 };
	const add = <T>(result: D1Result<T>) => {
		read.rows += result.meta.rows_read ?? 0;
		return result;
	};
	const inner = new WeakMap<object, D1PreparedStatement>();
	const wrap = (statement: D1PreparedStatement): D1PreparedStatement => {
		const wrapped = {
			bind: (...values: unknown[]) => wrap(statement.bind(...values)),
			all: async () => add(await statement.all()),
			run: async () => add(await statement.run()),
			first: async (column?: string) => {
				const row = (add(await statement.all()).results[0] ?? null) as Record<
					string,
					unknown
				> | null;
				return column === undefined ? row : (row?.[column] ?? null);
			},
			raw: () => {
				throw new Error("raw() is not counted");
			},
		} as unknown as D1PreparedStatement;
		inner.set(wrapped, statement);
		return wrapped;
	};
	const wrapper = {
		prepare: (query: string) => wrap(db.prepare(query)),
		batch: async (statements: D1PreparedStatement[]) => {
			const results = await db.batch(statements.map((s) => inner.get(s) ?? s));
			for (const r of results) add(r);
			return results;
		},
	} as unknown as D1Database;
	return { db: wrapper, read };
}

const unlimited: RateLimit = { limit: async () => ({ success: true }) };

async function rowsRead(path: string, headers: Record<string, string> = {}) {
	const { db, read } = counting(env.DB);
	const res = await worker.fetch(
		new Request(`http://app.test${path}`, { headers }),
		{ ...env, DB: db, API_LIMIT: unlimited },
		{} as ExecutionContext,
	);
	await res.arrayBuffer();
	return { status: res.status, rows: read.rows };
}

beforeEach(async () => {
	await loadSample(env.DB);
	// A whole year, so a year reads all twelve of its month documents.
	const year = new Map(
		Array.from({ length: 12 }, (_, i) => {
			const month = `2024-${String(i + 1).padStart(2, "0")}`;
			const report = { date: `${month}-10`, classification: "THEFT", synopsis: `In ${month}` };
			return [month, [report, { ...report, classification: "FRAUD" }]];
		}),
	);
	await replaceMonths(env.DB, { name: "2024.pdf", created: null }, year);
	// More files than the bound, so a route that read one row per file would show.
	for (let i = 0; i < 40; i++) {
		const url = `https://aptg.co/file${i}`;
		await upsertSourceFile(env.DB, {
			url,
			label: `2026 Report ${i}`,
			etag: null,
			lastModified: null,
			sha256: `hash${i}`,
			created: `2026-${String((i % 12) + 1).padStart(2, "0")}-01T08:00:00-07:00`,
			rangeFrom: null,
			rangeTo: null,
			statedTotal: 10,
			firstDate: null,
			lastDate: null,
			newClassifications: [],
			possibleClassifications: [],
			markedDuplicates: 0,
			r2Key: `reports/hash${i}.pdf`,
			firstSeen: "2026-12-01T14:00:00Z",
			lastChecked: "2026-12-14T14:00:00Z",
			status: "ok",
		});
	}
	// Two years of weekly runs, so a scan of the run log would show.
	for (let week = 0; week < 104; week++) {
		const day = `2025-01-01T14:${String(week % 60).padStart(2, "0")}:00Z`;
		await logRun(env.DB, {
			started: day,
			finished: day,
			fileUrl: week % 2 === 0 ? null : `https://aptg.co/file${week % 14}`,
			outcome: week % 3 === 0 ? "nothing new" : "ok",
			added: 0,
			removed: 0,
			problems: [],
			notes: [],
		});
	}
	await clearSnapshots(env.DB, "2026-12-16T00:00:00.000Z");
});

const long = "9".repeat(1900);

// Inputs that would widen a live query, if there were one.
const HOSTILE = [
	"/api/meta",
	`/api/meta?q=${long}`,
	"/api/meta?from=0001-01-01&to=9999-12-31&pageSize=100000&page=100000",
	"/api/overview",
	"/api/overview?page=999999999",
	"/api/months/2026-01",
	"/api/months/2026-01?from=0001-01-01&to=9999-12-31",
	"/api/months/2026-02",
	"/api/months/9999-12",
	"/api/months/0000-01",
	`/api/months/${long}`,
	"/api/data/2026",
	"/api/data/2025",
	"/api/data/2024",
	"/api/data/2026?from=0001-01-01&to=9999-12-31&group=service&group=traffic",
	"/api/data/2023",
	"/api/data/9999",
	"/api/data/0000",
	`/api/data/${long}`,
	"/api/health",
	"/api/status",
	`/api/status?${Array.from({ length: 300 }, () => "x=1").join("&")}`,
	"/api/records?q=a&from=0001-01-01&to=9999-12-31&pageSize=100",
	"/api/export.csv?page=100000",
	"/api/summary",
	"/api/nothing",
];

const UNKNOWN = [
	"/api/months/2026-02",
	"/api/months/9999-12",
	"/api/months/0000-01",
	`/api/months/${long}`,
	"/api/data/2023",
	"/api/data/9999",
	"/api/data/0000",
	`/api/data/${long}`,
	"/api/records?q=a&from=0001-01-01&to=9999-12-31&pageSize=100",
	"/api/export.csv?page=100000",
	"/api/summary",
	"/api/nothing",
];

it("reads at most 20 rows for unknown months, years and routes, before anything is stored", async () => {
	for (const path of UNKNOWN) {
		const { status, rows } = await rowsRead(path);
		expect(status, path).toBeGreaterThanOrEqual(400);
		expect(rows, path).toBeLessThanOrEqual(MAX_ROWS);
	}
});

it(`reads at most ${MAX_ROWS} rows for any request once the data's documents are stored`, async () => {
	// Documents are built once after each change: the first request for each builds it.
	const cold: Record<string, number> = {};
	for (const path of HOSTILE) cold[path] = (await rowsRead(path)).rows;
	// The counter counts: building the status lists all 40 files.
	expect(cold["/api/status"]).toBeGreaterThanOrEqual(40);

	const reads: Record<string, number> = {};
	for (const path of HOSTILE) {
		const { rows } = await rowsRead(path);
		reads[path.slice(0, 80)] = rows;
		expect(rows, path).toBeLessThanOrEqual(MAX_ROWS);
	}

	const etag = '"2026-12-16T00:00:00.000Z"';
	const notModified = await rowsRead("/api/data/2026", { "If-None-Match": etag });
	expect(notModified.status).toBe(304);
	expect(notModified.rows).toBeLessThanOrEqual(MAX_ROWS);
});

it("builds a year's documents once, not once per request", async () => {
	const first = await rowsRead("/api/data/2026");
	expect(first.rows).toBeGreaterThan(MAX_ROWS);
	for (let i = 0; i < 3; i++)
		expect((await rowsRead("/api/data/2026")).rows).toBeLessThanOrEqual(MAX_ROWS);
});
