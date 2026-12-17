import { env, exports } from "cloudflare:workers";
import { expect, it } from "vitest";
import { finishRun, logRun, replaceMonths, startRun, upsertSourceFile } from "./db/store";

it("answers the health check on an empty database", async () => {
	const res = await exports.default.fetch("http://app.test/api/health");
	expect(res.status).toBe(200);
	expect(await res.json()).toEqual({ ok: true, records: 0, months: 0, lastRun: null });
});

it("reports counts and the latest run", async () => {
	await replaceMonths(
		env.DB,
		{ name: "2026-11.pdf", created: null },
		new Map([["2026-11", [{ date: "2026-11-03", classification: "THEFT", synopsis: "x" }]]]),
	);
	const id = await startRun(env.DB, { started: "2026-12-14T14:00:00Z", fileUrl: null });
	await finishRun(env.DB, id, {
		finished: "2026-12-14T14:00:01Z",
		outcome: "ok",
		added: 1,
		removed: 0,
		problems: [],
		notes: [],
	});
	const body = await (await exports.default.fetch("http://app.test/api/health")).json();
	expect(body).toMatchObject({ ok: true, records: 1, months: 1, lastRun: { id, outcome: "ok" } });
});

it("gives the last check, the last ingest and each source file without internal details", async () => {
	expect(await (await exports.default.fetch("http://app.test/api/status")).json()).toEqual({
		lastCheck: null,
		lastIngest: null,
		files: [],
	});

	await upsertSourceFile(env.DB, {
		url: "https://aptg.co/LTBGZD",
		label: "2026 November Daily Activity Report",
		etag: '"f6242f"',
		lastModified: "Tue, 01 Dec 2026 14:50:32 GMT",
		sha256: "abc",
		created: "2026-12-01T07:48:35-07:00",
		rangeFrom: "2026-11-01",
		rangeTo: "2026-11-30",
		statedTotal: 327,
		firstDate: null,
		lastDate: null,
		newClassifications: [],
		possibleClassifications: [],
		markedDuplicates: 0,
		r2Key: "reports/abc.pdf",
		firstSeen: "2026-12-07T14:01:00Z",
		lastChecked: "2026-12-14T14:01:00Z",
		status: "ok",
	});
	const run = { added: 0, removed: 0, problems: [], notes: [] };
	await logRun(env.DB, {
		...run,
		started: "2026-12-07T14:01:00Z",
		finished: "2026-12-07T14:01:02Z",
		fileUrl: "https://aptg.co/LTBGZD",
		outcome: "ok",
	});
	await logRun(env.DB, {
		...run,
		started: "2026-12-14T14:00:00Z",
		finished: "2026-12-14T14:00:01Z",
		fileUrl: null,
		outcome: "nothing new",
	});

	expect(await (await exports.default.fetch("http://app.test/api/status")).json()).toEqual({
		lastCheck: "2026-12-14T14:00:00Z",
		lastIngest: "2026-12-07T14:01:02Z",
		files: [
			{
				label: "2026 November Daily Activity Report",
				url: "https://aptg.co/LTBGZD",
				from: "2026-11-01",
				to: "2026-11-30",
				statedTotal: 327,
				firstDate: null,
				lastDate: null,
				newClassifications: [],
				possibleClassifications: [],
				markedDuplicates: 0,
				status: "ok",
				lastRead: "2026-12-14T14:01:00Z",
			},
		],
	});
});
