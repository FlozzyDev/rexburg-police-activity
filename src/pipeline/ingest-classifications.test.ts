import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { getSourceFile } from "../db/store";
import { ingestFile } from "./ingest-file";
import { db, lockout, NOVEMBER_URL, records, reportText, setup, sha256, theft } from "./ingest-kit";

describe("ingestFile and classifications the site does not know", () => {
	it("accepts a file with a new classification of the right shape and records it", async () => {
		const added = "11/7/2026 PARKING COMPLAINT Vehicle blocking a driveway.";
		const text = reportText({
			created: "20261201074835",
			from: "11/1/2026",
			to: "11/30/2026",
			rows: [theft, added, lockout],
		});
		const { deps } = setup({ [NOVEMBER_URL]: "pdf new" }, { "pdf new": text });
		const result = await ingestFile(deps, { url: NOVEMBER_URL, label: "November 2026" });
		expect(result).toMatchObject({
			outcome: "ok",
			added: 3,
			notes: [
				'New classification "PARKING COMPLAINT", 1 row, put in Other; the name may be incomplete',
			],
		});
		const { results } = await db
			.prepare("SELECT group_id FROM records WHERE classification = 'PARKING COMPLAINT'")
			.all<{ group_id: string }>();
		expect(results).toEqual([{ group_id: "other" }]);
		expect(await getSourceFile(db, NOVEMBER_URL)).toMatchObject({
			status: "ok",
			firstDate: "2026-11-03",
			lastDate: "2026-11-07",
			newClassifications: [{ name: "PARKING COMPLAINT", rows: 1, uncertain: true }],
		});
	});

	it("still refuses a file whose unknown classification is a misread column", async () => {
		const misread = "11/7/2026 OFFICERS RESPONDED TO A CALL, AND LEFT. Nothing more.";
		const text = reportText({
			created: "20261201074835",
			from: "11/1/2026",
			to: "11/30/2026",
			rows: [theft, misread],
		});
		const { deps } = setup({ [NOVEMBER_URL]: "pdf misread" }, { "pdf misread": text });
		const result = await ingestFile(deps, { url: NOVEMBER_URL, label: "November 2026" });
		expect(result).toEqual({
			outcome: "refused",
			problems: ['Unknown classification "OFFICERS RESPONDED TO A CALL, AND LEFT." on 2026-11-07'],
		});
		expect(await records()).toEqual([]);
		expect(await getSourceFile(db, NOVEMBER_URL)).toMatchObject({
			status: "refused",
			firstDate: null,
			lastDate: null,
			newClassifications: [],
		});
		const stored = await env.REPORTS.get(`reports/${await sha256("pdf misread")}.pdf`);
		expect(await stored?.text()).toBe("pdf misread");
	});
});
