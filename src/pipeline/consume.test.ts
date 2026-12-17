import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { getSnapshot } from "../db/snapshots";
import { latestRuns } from "../db/store";
import { consume, type IngestMessage } from "./consume";
import type { IngestDeps } from "./ingest-file";

const db = env.DB;
const URL = "https://aptg.co/LTBGZD";
const LABEL = "2026 November Daily Activity Report";

function text(total: number): string {
	return [
		"## Metadata",
		"- CreationDate=D:20261201074835-07'00'",
		"## Contents",
		"### Page 1",
		"Daily Activity ReportDate Reported BETWEEN '11/1/2026' AND '11/30/2026'",
		`Total Records: ${total}REXBURG POLICE DEPARTMENT25 EAST MAIN STREET`,
		"RPD@REXBURG.ORGPrimary Classification Synopsis11/3/2026 THEFT Bicycle reported taken.",
		"11/4/2026 PUBLIC SERVICE Vehicle lockout assisted.",
		"For more information about a specific item, contact the Rexburg Police Department at",
		"208.359.3000Page 1/1",
		"",
	].join("\n");
}

function deps(served: string | null): IngestDeps {
	return {
		db,
		bucket: env.REPORTS,
		now: () => "2026-12-16T14:05:00Z",
		fetch: (async () =>
			served === null
				? new Response("gone", { status: 503 })
				: new Response(served, { headers: { etag: `"${served}"` } })) as typeof fetch,
		convert: async (pdf) => {
			const bytes = new TextDecoder().decode(pdf);
			return bytes === "good" ? text(2) : text(5);
		},
	};
}

function message(): IngestMessage & { acked: number; retried: number } {
	const m = {
		body: { url: URL, label: LABEL },
		acked: 0,
		retried: 0,
		ack: () => {
			m.acked++;
		},
		retry: () => {
			m.retried++;
		},
	};
	return m;
}

async function lastRun() {
	const [run] = await latestRuns(db, 1);
	return run && { ...run, id: undefined };
}

describe("consume", () => {
	it("acks an ingested file and records its counts", async () => {
		const m = message();
		expect((await consume(deps("good"), m)).outcome).toBe("ok");
		expect([m.acked, m.retried]).toEqual([1, 0]);
		expect(await lastRun()).toEqual({
			id: undefined,
			started: "2026-12-16T14:05:00Z",
			finished: "2026-12-16T14:05:00Z",
			outcome: "ok",
			fileUrl: URL,
			added: 2,
			removed: 0,
			problems: [],
			notes: [],
		});
	});

	it("keeps an accepted file's notes apart from its problems", async () => {
		const withNew = text(3).replace(
			"11/4/2026 PUBLIC SERVICE Vehicle lockout assisted.",
			"11/4/2026 PUBLIC SERVICE Vehicle lockout assisted.\n11/5/2026 PARKING COMPLAINT Car blocking a drive.",
		);
		const d = { ...deps("new"), convert: async () => withNew };
		expect((await consume(d, message())).outcome).toBe("ok");
		expect(await lastRun()).toMatchObject({
			outcome: "ok",
			added: 3,
			problems: [],
			notes: [
				'New classification "PARKING COMPLAINT", 1 row, put in Other; the name may be incomplete',
			],
		});
	});

	it("throws the stored documents away after an ingest, and not after an unchanged file", async () => {
		const count = async () =>
			(
				await db
					.prepare("SELECT count(*) AS n FROM snapshots WHERE key = 'overview'")
					.first<{ n: number }>()
			)?.n;
		await getSnapshot(db, "overview", async () => ({}), deps("good").now);
		await consume(deps("good"), message());
		expect(await count()).toBe(0);
		await getSnapshot(db, "overview", async () => ({}), deps("good").now);
		await consume(deps("good"), message());
		expect(await count()).toBe(1);
	});

	it("acks an unchanged file and records nothing new", async () => {
		await consume(deps("good"), message());
		const m = message();
		expect((await consume(deps("good"), m)).outcome).toBe("unchanged");
		expect([m.acked, m.retried]).toEqual([1, 0]);
		expect(await lastRun()).toMatchObject({ outcome: "nothing new", added: 0, problems: [] });
	});

	it("acks a refused file and records why", async () => {
		const m = message();
		expect((await consume(deps("bad"), m)).outcome).toBe("refused");
		expect([m.acked, m.retried]).toEqual([1, 0]);
		expect(await lastRun()).toMatchObject({
			outcome: "refused",
			fileUrl: URL,
			problems: ["Parsed 2 records but the header states 5"],
		});
	});

	it("retries a failed download and records the failure", async () => {
		const m = message();
		expect((await consume(deps(null), m)).outcome).toBe("failed");
		expect([m.acked, m.retried]).toEqual([0, 1]);
		expect(await lastRun()).toMatchObject({
			outcome: "failed",
			fileUrl: URL,
			problems: ["Download failed: HTTP 503"],
		});
	});
});
