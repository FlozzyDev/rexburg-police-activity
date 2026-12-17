import { Hono } from "hono";
import { buildMonth, buildOverview, getMeta, getSnapshot, getYearData } from "../db/snapshots";
import { hasMonths, newestReport, runTimes } from "../db/store";
import type { Env } from "../env";
import { isMonth } from "./filters";
import type { MetaResponse } from "./types";

export const PAGE_URL = "https://www.rexburg.org/o/police/page/police-activity-summary";

// Every route reads a fixed handful of stored rows: documents built when the data changes, and
// small lookups by key. Nothing a visitor sends widens a query.
export const api = new Hono<{ Bindings: Env }>();

api.use("*", async (c, next) => {
	await next();
	c.header("Cache-Control", c.res.status < 400 ? "public, max-age=300" : "no-store");
});

const now = () => new Date().toISOString();

// Check times change on runs that change no data, so they are read live beside the snapshot.
api.get("/meta", async (c) => {
	const [meta, times, newest] = await Promise.all([
		getMeta(c.env.DB, now),
		runTimes(c.env.DB),
		newestReport(c.env.DB),
	]);
	// A first load logs no ingest, so the newest report's own date stands in.
	const body: MetaResponse = {
		...meta,
		lastChecked: times.lastCheck,
		lastUpdated: times.lastIngest ?? newest,
	};
	return c.json(body);
});

api.get("/overview", async (c) => {
	const overview = await getSnapshot(c.env.DB, "overview", () => buildOverview(c.env.DB), now);
	if (overview === null) return c.json({ error: "There are no records yet." }, 404);
	return c.json(overview);
});

api.get("/months/:month", async (c) => {
	const month = c.req.param("month");
	if (!isMonth(month)) return c.json({ error: "A month is written YYYY-MM." }, 400);
	const missing = () => c.json({ error: `There are no records for ${month}.` }, 404);
	if (!(await hasMonths(c.env.DB, month, month))) return missing();
	const body = await getSnapshot(
		c.env.DB,
		`month:${month}`,
		() => buildMonth(c.env.DB, month),
		now,
	);
	return body === null ? missing() : c.json(body);
});

// Cloudflare weakens a strong ETag (W/"...") when it compresses, so tags are compared weakly.
export function matches(ifNoneMatch: string | undefined, etag: string): boolean {
	if (ifNoneMatch === undefined) return false;
	return ifNoneMatch
		.split(",")
		.map((tag) => tag.trim().replace(/^W\//, ""))
		.some((tag) => tag === "*" || tag === etag);
}

api.get("/data/:year", async (c) => {
	const year = c.req.param("year");
	if (!/^\d{4}$/.test(year)) return c.json({ error: "A year is written YYYY." }, 400);
	const missing = () => c.json({ error: `There are no records for ${year}.` }, 404);
	if (!(await hasMonths(c.env.DB, `${year}-01`, `${year}-12`))) return missing();
	const data = await getYearData(c.env.DB, year, now);
	if (data === null) return missing();
	const etag = `"${data.version}"`;
	if (matches(c.req.header("If-None-Match"), etag)) return c.body(null, 304, { ETag: etag });
	return c.body(data.json, 200, { "Content-Type": "application/json", ETag: etag });
});
