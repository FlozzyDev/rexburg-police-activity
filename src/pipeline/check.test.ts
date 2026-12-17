import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import seedSources from "../../scripts/seed-sources.json?raw";
import { seedSql } from "../../scripts/seed-sql";
import cityPage from "../../test/fixtures/city-page.html.txt?raw";
import { latestRuns, logRun, type SourceFile, upsertSourceFile } from "../db/store";
import { findReports, type ReportLink } from "../ingest/discover";
import { checkForNew, MAX_QUEUED, USER_AGENT } from "./check";

const db = env.DB;
const PAGE = "https://www.rexburg.org/o/police/page/police-activity-summary";
const reports = findReports(cityPage, PAGE);
const NOVEMBER = "https://aptg.co/LTBGZD";
const DECEMBER = "https://aptg.co/t9jQjh";

type Served = { page?: string | Error; validators?: (url: string) => Record<string, string> };

// A fake city server: the page, and a HEAD answer per file with the validators given.
function setup(served: Served = {}) {
	const requests: { url: string; method: string; agent: string | null }[] = [];
	const sent: ReportLink[] = [];
	const deps = {
		db,
		now: () => "2026-12-16T14:00:00Z",
		enqueue: async (source: ReportLink) => {
			sent.push(source);
		},
		fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
			const url = String(input);
			const method = init?.method ?? "GET";
			requests.push({ url, method, agent: new Headers(init?.headers).get("user-agent") });
			if (url === PAGE) {
				const page = served.page ?? cityPage;
				if (page instanceof Error) throw page;
				return new Response(page);
			}
			if (method === "HEAD") return new Response(null, { headers: served.validators?.(url) ?? {} });
			return new Response("unexpected", { status: 500 });
		}) as typeof fetch,
	};
	return { deps, requests, sent };
}

const etagOf = (url: string) => `"${url.slice(-6)}"`;
const standard = (url: string) => ({
	etag: etagOf(url),
	"last-modified": "Tue, 01 Dec 2026 14:50:32 GMT",
});

async function ingested(status: (url: string) => string = () => "ok") {
	for (const { url, label } of reports) {
		const row: SourceFile = {
			url,
			label,
			etag: etagOf(url),
			lastModified: "Tue, 01 Dec 2026 14:50:32 GMT",
			sha256: "abc",
			created: null,
			rangeFrom: null,
			rangeTo: null,
			statedTotal: 1,
			firstDate: null,
			lastDate: null,
			newClassifications: [],
			possibleClassifications: [],
			markedDuplicates: 0,
			r2Key: "reports/abc.pdf",
			firstSeen: "2026-12-09T14:00:00Z",
			lastChecked: "2026-12-09T14:00:00Z",
			status: status(url),
		};
		await upsertSourceFile(db, row);
		await logRun(db, {
			started: "2026-12-09T14:01:00Z",
			finished: "2026-12-09T14:01:01Z",
			fileUrl: url,
			outcome: row.status === "ok" ? "ok" : "refused",
			added: 1,
			removed: 0,
			problems: [],
			notes: [],
		});
	}
}

async function lastRun() {
	const [run] = await latestRuns(db, 1);
	return { outcome: run?.outcome, fileUrl: run?.fileUrl, problems: run?.problems };
}

describe("checkForNew", () => {
	it("queues all 14 files on a first check, without HEAD requests", async () => {
		const { deps, requests, sent } = setup({ validators: standard });
		const result = await checkForNew(deps, PAGE);
		expect(result.found).toBe(14);
		expect(result.queued).toEqual(reports.map((r) => ({ ...r, why: "new" })));
		expect(sent).toEqual(reports);
		expect(requests).toEqual([{ url: PAGE, method: "GET", agent: USER_AGENT }]);
		expect(await lastRun()).toEqual({ outcome: "ok", fileUrl: null, problems: [] });
	});

	it("queues nothing once every file is ingested with the same validators", async () => {
		await ingested();
		const { deps, requests, sent } = setup({ validators: standard });
		expect(await checkForNew(deps, PAGE)).toEqual({ found: 14, queued: [] });
		expect(sent).toEqual([]);
		expect(requests).toHaveLength(15);
		expect(requests.filter((r) => r.method === "HEAD")).toHaveLength(14);
		expect(requests.every((r) => r.agent === USER_AGENT)).toBe(true);
		expect(await lastRun()).toEqual({ outcome: "nothing new", fileUrl: null, problems: [] });
	});

	it("queues the one file whose ETag changed", async () => {
		await ingested();
		const { deps, sent } = setup({
			validators: (url) => (url === NOVEMBER ? { ...standard(url), etag: '"new"' } : standard(url)),
		});
		const result = await checkForNew(deps, PAGE);
		expect(result.queued).toEqual([
			{ url: NOVEMBER, label: "2026 November Daily Activity Report", why: "ETag changed" },
		]);
		expect(sent).toEqual([{ url: NOVEMBER, label: "2026 November Daily Activity Report" }]);
	});

	it("queues a file whose Last-Modified changed and one whose last attempt failed", async () => {
		await ingested();
		await logRun(db, {
			started: "2026-12-10T14:00:00Z",
			finished: "2026-12-10T14:00:01Z",
			fileUrl: "https://5il.co/3jh7b",
			outcome: "failed",
			added: 0,
			removed: 0,
			problems: ["Download failed: HTTP 503"],
			notes: [],
		});
		const { deps } = setup({
			validators: (url) =>
				url === DECEMBER
					? { ...standard(url), "last-modified": "Wed, 16 Dec 2026 09:00:00 GMT" }
					: standard(url),
		});
		const result = await checkForNew(deps, PAGE);
		expect(result.queued.map((q) => [q.url, q.why])).toEqual([
			["https://5il.co/3jh7b", "last attempt failed"],
			[DECEMBER, "Last-Modified changed"],
		]);
	});

	it("queues a refused file again only when its validators change", async () => {
		await ingested((url) => (url === NOVEMBER || url === DECEMBER ? "refused" : "ok"));
		const { deps } = setup({
			validators: (url) => (url === DECEMBER ? { etag: '"other"' } : standard(url)),
		});
		const result = await checkForNew(deps, PAGE);
		expect(result.queued.map((q) => [q.url, q.why])).toEqual([[DECEMBER, "ETag changed"]]);
	});

	it("without validators, queues only the current and previous month and unknown urls", async () => {
		await ingested((url) => (url === DECEMBER ? "refused" : "ok"));
		const extra = `<a href="https://aptg.co/zzzzzz">2027 January Daily Activity Report</a>`;
		const { deps } = setup({ page: cityPage + extra });
		const result = await checkForNew(deps, PAGE);
		expect(result.queued.map((q) => [q.url, q.why])).toEqual([
			[NOVEMBER, "recent month, no validators"],
			["https://aptg.co/zzzzzz", "new"],
		]);
	});

	it("queues nothing and records a failed run when the page cannot be read", async () => {
		await ingested();
		for (const [page, problem] of [
			[new Error("network down"), "City page could not be fetched: network down"],
			["<html><body>Page moved</body></html>", "No report links found on the city page"],
		] as const) {
			const { deps, sent } = setup({ page, validators: standard });
			expect(await checkForNew(deps, PAGE)).toEqual({ found: 0, queued: [] });
			expect(sent).toEqual([]);
			expect(await lastRun()).toEqual({ outcome: "failed", fileUrl: null, problems: [problem] });
		}

		const { deps, sent } = setup();
		const down = {
			...deps,
			fetch: (async () => new Response("busy", { status: 503 })) as typeof fetch,
		};
		expect(await checkForNew(down, PAGE)).toEqual({ found: 0, queued: [] });
		expect(sent).toEqual([]);
		expect(await lastRun()).toEqual({
			outcome: "failed",
			fileUrl: null,
			problems: ["City page answered HTTP 503"],
		});
	});

	it("queues nothing right after the first load, whose rows carry the city's validators", async () => {
		const sources: { url: string; label: string; etag: string; lastModified: string }[] =
			JSON.parse(seedSources);
		const files = sources.map((s) => ({
			url: s.url,
			label: s.label,
			sha256: "ff",
			created: null,
			rangeFrom: null,
			rangeTo: null,
			statedTotal: 1,
			firstDate: null,
			lastDate: null,
			newClassifications: [],
			possibleClassifications: [],
			markedDuplicates: 0,
			etag: s.etag,
			lastModified: s.lastModified,
		}));
		const sql = seedSql([], [], files, "2026-12-16T12:00:00Z");
		const statements = sql.split(";\n").filter((q) => q.trim() !== "");
		await db.batch(statements.map((q) => db.prepare(q)));

		const byUrl = new Map(sources.map((s) => [s.url, s]));
		const { deps, requests, sent } = setup({
			validators: (url) => {
				const s = byUrl.get(url);
				if (!s) return {} as Record<string, string>;
				// The host sends the same tag weak or strong depending on compression.
				const etag = s.etag.startsWith("W/") ? s.etag.slice(2) : `W/${s.etag}`;
				return { etag, "last-modified": s.lastModified };
			},
		});
		expect(await checkForNew(deps, PAGE)).toEqual({ found: 14, queued: [] });
		expect(sent).toEqual([]);
		expect(requests.filter((r) => r.method === "HEAD")).toHaveLength(14);
		expect(await lastRun()).toMatchObject({ outcome: "nothing new" });
	});
});

describe("checkForNew limits", () => {
	it("queues only links from the city page, and at most 20 in one run", async () => {
		const links = Array.from(
			{ length: 25 },
			(_, i) => `<a href="https://aptg.co/file${i}">2026 Report ${i} Daily Activity Report</a>`,
		).join("");
		const page = `<p>${links}<a href="https://aptg.co/badge">App Store</a></p>`;
		const { deps, sent } = setup({ page });
		const result = await checkForNew(deps, PAGE);
		expect(result.found).toBe(25);
		expect(sent).toHaveLength(MAX_QUEUED);
		expect(MAX_QUEUED).toBe(20);
		const onPage = new Set(findReports(page, PAGE).map((r) => r.url));
		expect(sent.every((s) => onPage.has(s.url))).toBe(true);
		expect(sent.map((s) => s.url)).not.toContain("https://aptg.co/badge");
	});
});
