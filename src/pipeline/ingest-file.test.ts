import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import reportStart from "../../test/fixtures/report-start.md?raw";
import { getMeta } from "../db/snapshots";
import { getMonths, getSourceFile, setAsideTotal, upsertSourceFile } from "../db/store";
import { ingestFile } from "./ingest-file";
import {
	accident,
	db,
	fraud,
	lockout,
	NOVEMBER_URL,
	records,
	reportText,
	setup,
	sha256,
	theft,
} from "./ingest-kit";

const november1 = reportText({
	created: "20261201074835",
	from: "11/1/2026",
	to: "11/30/2026",
	rows: [theft, accident, lockout],
});
const november2 = reportText({
	created: "20261202080000",
	from: "11/1/2026",
	to: "11/30/2026",
	rows: [theft, lockout, fraud],
});

describe("ingestFile", () => {
	it("adds the rows of a first file and keeps the PDF and its details", async () => {
		const { deps } = setup({ [NOVEMBER_URL]: "pdf v1" }, { "pdf v1": november1 });
		const result = await ingestFile(deps, { url: NOVEMBER_URL, label: "November 2026" });
		expect(result).toEqual({
			outcome: "ok",
			added: 3,
			removed: 0,
			months: ["2026-11"],
			skipped: [],
			outOfPlace: [],
			notes: [],
		});
		expect(await records()).toEqual([
			{
				date: "2026-11-03",
				synopsis: "Bicycle reported taken from a rack.",
				source_file: NOVEMBER_URL,
			},
			{
				date: "2026-11-04",
				synopsis: "Two vehicle crash, no injuries.",
				source_file: NOVEMBER_URL,
			},
			{ date: "2026-11-05", synopsis: "Vehicle lockout assisted.", source_file: NOVEMBER_URL },
		]);
		expect(await getMonths(db)).toEqual(
			new Map([
				["2026-11", { sourceFile: NOVEMBER_URL, sourceCreated: "2026-12-01T07:48:35-07:00" }],
			]),
		);

		const hash = await sha256("pdf v1");
		const stored = await env.REPORTS.get(`reports/${hash}.pdf`);
		expect(await stored?.text()).toBe("pdf v1");
		expect(await getSourceFile(db, NOVEMBER_URL)).toEqual({
			url: NOVEMBER_URL,
			label: "November 2026",
			etag: '"pdf v1"',
			lastModified: "Tue, 01 Dec 2026 15:00:00 GMT",
			sha256: hash,
			created: "2026-12-01T07:48:35-07:00",
			rangeFrom: "2026-11-01",
			rangeTo: "2026-11-30",
			statedTotal: 3,
			firstDate: "2026-11-03",
			lastDate: "2026-11-05",
			newClassifications: [],
			possibleClassifications: [],
			markedDuplicates: 0,
			r2Key: `reports/${hash}.pdf`,
			firstSeen: "2026-12-16T12:00:00Z",
			lastChecked: "2026-12-16T12:00:00Z",
			status: "ok",
		});
	});

	it("does not store rows the department marked as duplicates, and counts them", async () => {
		const marked =
			"11/6/2026 DEPARTMENT INFO This is a duplicate of case #202603751 and can be deleted.";
		const text = reportText({
			created: "20261201074835",
			from: "11/1/2026",
			to: "11/30/2026",
			rows: [theft, marked, lockout],
		});
		const { deps } = setup({ [NOVEMBER_URL]: "pdf d" }, { "pdf d": text });
		const result = await ingestFile(deps, { url: NOVEMBER_URL, label: "November 2026" });
		expect(result).toMatchObject({ outcome: "ok", added: 2 });
		expect((await records()).map((r) => r.date)).toEqual(["2026-11-03", "2026-11-05"]);
		const row = await getSourceFile(db, NOVEMBER_URL);
		expect(row).toMatchObject({ statedTotal: 3, markedDuplicates: 1, lastDate: "2026-11-05" });
		expect(await setAsideTotal(db)).toBe(1);
		const meta = await getMeta(db, () => "2026-12-16T12:00:01Z");
		expect(meta).toMatchObject({ total: 2, setAside: 1 });
	});

	it("returns unchanged for the same bytes without converting", async () => {
		const { deps, calls } = setup({ [NOVEMBER_URL]: "pdf v1" }, { "pdf v1": november1 });
		await ingestFile(deps, { url: NOVEMBER_URL, label: "November 2026" });
		const later = { ...deps, now: () => "2026-12-23T12:00:00Z" };
		expect(await ingestFile(later, { url: NOVEMBER_URL, label: "November 2026" })).toEqual({
			outcome: "unchanged",
		});
		expect(calls.convert).toBe(1);
		const row = await getSourceFile(db, NOVEMBER_URL);
		expect(row?.firstSeen).toBe("2026-12-16T12:00:00Z");
		expect(row?.lastChecked).toBe("2026-12-23T12:00:00Z");
		expect(await records()).toHaveLength(3);
	});

	it("stores the validators of an unchanged file that had none", async () => {
		const { deps } = setup({ [NOVEMBER_URL]: "pdf v1" }, { "pdf v1": november1 });
		await ingestFile(deps, { url: NOVEMBER_URL, label: "November 2026" });
		const seeded = await getSourceFile(db, NOVEMBER_URL);
		if (!seeded) throw new Error("no row");
		await upsertSourceFile(db, { ...seeded, etag: null, lastModified: null });

		expect(await ingestFile(deps, { url: NOVEMBER_URL, label: "November 2026" })).toEqual({
			outcome: "unchanged",
		});
		expect(await getSourceFile(db, NOVEMBER_URL)).toMatchObject({
			etag: '"pdf v1"',
			lastModified: "Tue, 01 Dec 2026 15:00:00 GMT",
			sha256: seeded.sha256,
			status: "ok",
		});
	});

	it("keeps the stored validators when an unchanged download carries none", async () => {
		const { deps } = setup({ [NOVEMBER_URL]: "pdf v1" }, { "pdf v1": november1 });
		await ingestFile(deps, { url: NOVEMBER_URL, label: "November 2026" });
		const bare = {
			...deps,
			now: () => "2026-12-23T12:00:00Z",
			fetch: (async () => new Response("pdf v1")) as typeof fetch,
		};
		expect(await ingestFile(bare, { url: NOVEMBER_URL, label: "November 2026" })).toEqual({
			outcome: "unchanged",
		});
		expect(await getSourceFile(db, NOVEMBER_URL)).toMatchObject({
			etag: '"pdf v1"',
			lastModified: "Tue, 01 Dec 2026 15:00:00 GMT",
			lastChecked: "2026-12-23T12:00:00Z",
		});
	});

	it("replaces the months of a changed revision of the same url", async () => {
		const texts = { "pdf v1": november1, "pdf v2": november2 };
		await ingestFile(setup({ [NOVEMBER_URL]: "pdf v1" }, texts).deps, {
			url: NOVEMBER_URL,
			label: "November 2026",
		});
		const result = await ingestFile(setup({ [NOVEMBER_URL]: "pdf v2" }, texts).deps, {
			url: NOVEMBER_URL,
			label: "November 2026",
		});
		expect(result).toMatchObject({ outcome: "ok", added: 1, removed: 1, months: ["2026-11"] });
		expect((await records()).map((r) => r.synopsis)).toEqual([
			"Bicycle reported taken from a rack.",
			"Vehicle lockout assisted.",
			"Phone scam reported.",
		]);
		expect((await getSourceFile(db, NOVEMBER_URL))?.sha256).toBe(await sha256("pdf v2"));
	});

	it("refuses a text whose count differs from its stated total and leaves D1 alone", async () => {
		const texts = {
			"pdf v1": november1,
			short: reportText({
				created: "20261203080000",
				from: "11/1/2026",
				to: "11/30/2026",
				rows: [fraud],
				total: 2,
			}),
		};
		await ingestFile(setup({ [NOVEMBER_URL]: "pdf v1" }, texts).deps, {
			url: NOVEMBER_URL,
			label: "November 2026",
		});
		const before = await records();
		const monthsBefore = await getMonths(db);

		const result = await ingestFile(setup({ [NOVEMBER_URL]: "short" }, texts).deps, {
			url: NOVEMBER_URL,
			label: "November 2026",
		});
		expect(result).toEqual({
			outcome: "refused",
			problems: ["Parsed 1 records but the header states 2"],
		});
		expect(await records()).toEqual(before);
		expect(await getMonths(db)).toEqual(monthsBefore);
		const good = await sha256("pdf v1");
		const kept = {
			sha256: good,
			created: "2026-12-01T07:48:35-07:00",
			rangeFrom: "2026-11-01",
			rangeTo: "2026-11-30",
			statedTotal: 3,
			r2Key: `reports/${good}.pdf`,
			status: "refused",
		};
		expect(await getSourceFile(db, NOVEMBER_URL)).toMatchObject({ ...kept, etag: '"short"' });

		const shorter = reportText({
			created: "20261204080000",
			from: "11/1/2026",
			to: "11/30/2026",
			rows: [theft],
			total: 5,
		});
		const again = await ingestFile(
			setup({ [NOVEMBER_URL]: "shorter" }, { ...texts, shorter }).deps,
			{ url: NOVEMBER_URL, label: "November 2026" },
		);
		expect(again.outcome).toBe("refused");
		expect(await getSourceFile(db, NOVEMBER_URL)).toMatchObject({ ...kept, etag: '"shorter"' });
		expect(await records()).toEqual(before);
	});

	it("describes a refused first revision by its own details", async () => {
		const short = reportText({
			created: "20261203080000",
			from: "11/1/2026",
			to: "11/30/2026",
			rows: [fraud],
			total: 2,
		});
		await ingestFile(setup({ [NOVEMBER_URL]: "short" }, { short }).deps, {
			url: NOVEMBER_URL,
			label: "November 2026",
		});
		expect(await getSourceFile(db, NOVEMBER_URL)).toMatchObject({
			sha256: await sha256("short"),
			statedTotal: 2,
			etag: '"short"',
			status: "refused",
		});
	});

	it("refuses a real report excerpt that does not add up", async () => {
		const url = "https://example.test/excerpt.pdf";
		const { deps } = setup({ [url]: "excerpt" }, { excerpt: reportStart });
		const result = await ingestFile(deps, { url, label: "November 2026" });
		expect(result.outcome).toBe("refused");
		expect(await records()).toEqual([]);
		expect(await getMonths(db)).toEqual(new Map());
	});

	it("skips the month an older snapshot shares with a newer monthly file", async () => {
		const march = reportText({
			created: "20260401080000",
			from: "3/1/2026",
			to: "3/31/2026",
			rows: ["3/2/2026 SECURITY CHECK Business found secure, door locked."],
		});
		const snapshot = reportText({
			created: "20260316122505",
			from: "1/1/2026",
			to: "3/16/2026",
			rows: ["1/5/2026 DUI Driver arrested.", "3/2/2026 SECURITY CHECK Business found secure."],
		});
		const urls = { march: "https://example.test/march.pdf", ytd: "https://example.test/2025.pdf" };
		const { deps } = setup({ [urls.march]: "march", [urls.ytd]: "snapshot" }, { march, snapshot });
		await ingestFile(deps, { url: urls.march, label: "March 2026" });
		const result = await ingestFile(deps, { url: urls.ytd, label: "2025" });
		expect(result).toEqual({
			outcome: "ok",
			added: 1,
			removed: 0,
			months: ["2026-01"],
			skipped: [{ month: "2026-03", reason: `${urls.march} is newer` }],
			outOfPlace: [],
			notes: [],
		});
		expect(await records()).toEqual([
			{ date: "2026-01-05", synopsis: "Driver arrested.", source_file: urls.ytd },
			{
				date: "2026-03-02",
				synopsis: "Business found secure, door locked.",
				source_file: urls.march,
			},
		]);
	});

	it("returns failed when the download or the conversion fails", async () => {
		const missing = setup({}, {});
		expect(
			await ingestFile(missing.deps, { url: "https://example.test/gone.pdf", label: "Gone" }),
		).toEqual({ outcome: "failed", message: "Download failed: HTTP 404" });

		const offline = {
			...missing.deps,
			fetch: (async () => {
				throw new Error("network down");
			}) as typeof fetch,
		};
		expect(await ingestFile(offline, { url: NOVEMBER_URL, label: "November 2026" })).toEqual({
			outcome: "failed",
			message: "Download failed: network down",
		});

		const unreadable = setup({ [NOVEMBER_URL]: "garbled" }, {});
		expect(
			await ingestFile(unreadable.deps, { url: NOVEMBER_URL, label: "November 2026" }),
		).toEqual({ outcome: "failed", message: "Conversion failed: unreadable" });
		expect(await records()).toEqual([]);
		expect(await getSourceFile(db, NOVEMBER_URL)).toBeNull();
	});
});
