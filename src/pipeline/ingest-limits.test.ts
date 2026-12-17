import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import { getSourceFile } from "../db/store";
import { type IngestDeps, ingestFile, MAX_PDF_BYTES } from "./ingest-file";

const MB = 1024 * 1024;
const URL_A = "https://aptg.co/LTBGZD";
const URL_B = "https://aptg.co/t9jQjh";
const source = { url: URL_A, label: "2026 November Daily Activity Report" };
const tooLarge = { outcome: "failed", message: "Download refused: the file is larger than 20 MB" };

function deps(respond: () => Response, convert: IngestDeps["convert"] = async () => "") {
	return {
		db: env.DB,
		bucket: env.REPORTS,
		now: () => "2026-12-16T12:00:00Z",
		fetch: (async () => respond()) as typeof fetch,
		convert,
	} satisfies IngestDeps;
}

// A body that never ends, counting the 1 MB chunks read from it.
function endless(headers: Record<string, string> = {}) {
	const pulls = { count: 0 };
	const respond = () =>
		new Response(
			new ReadableStream<Uint8Array>({
				pull(controller) {
					pulls.count++;
					controller.enqueue(new Uint8Array(MB));
				},
			}),
			{ headers },
		);
	return { respond, pulls };
}

async function storedKeys(): Promise<string[]> {
	return (await env.REPORTS.list()).objects.map((o) => o.key);
}

it("refuses a file whose stated length is over 20 MB without reading it", async () => {
	const { respond, pulls } = endless({ "content-length": String(MAX_PDF_BYTES + 1) });
	expect(await ingestFile(deps(respond), source)).toEqual(tooLarge);
	expect(pulls.count).toBeLessThanOrEqual(2);
	expect(await storedKeys()).toEqual([]);
});

it("stops reading a body that passes 20 MB and stores nothing", async () => {
	const { respond, pulls } = endless();
	expect(await ingestFile(deps(respond), source)).toEqual(tooLarge);
	expect(pulls.count).toBeGreaterThan(20);
	expect(pulls.count).toBeLessThanOrEqual(23);
	expect(await storedKeys()).toEqual([]);
	expect(await getSourceFile(env.DB, URL_A)).toBeNull();
});

it("reads a file of exactly 20 MB whole", async () => {
	let size = -1;
	const result = await ingestFile(
		deps(
			() => new Response(new Uint8Array(MAX_PDF_BYTES)),
			async (pdf) => {
				size = pdf.byteLength;
				throw new Error("unreadable");
			},
		),
		source,
	);
	expect(result).toEqual({ outcome: "failed", message: "Conversion failed: unreadable" });
	expect(size).toBe(MAX_PDF_BYTES);
});

it("writes a file to the bucket once per content hash", async () => {
	const puts: string[] = [];
	const bucket = env.REPORTS;
	const counting = {
		...deps(
			() => new Response("same bytes"),
			async () => "not a report",
		),
		bucket: {
			head: (key: string) => bucket.head(key),
			put: (key: string, value: ArrayBuffer, options?: R2PutOptions) => {
				puts.push(key);
				return bucket.put(key, value, options);
			},
		} as R2Bucket,
	};
	// A refused file is read again on the next run; the same bytes, from any address, are not rewritten.
	for (const url of [URL_A, URL_A, URL_B])
		expect(await ingestFile(counting, { url, label: "Report" })).toMatchObject({
			outcome: "refused",
		});
	expect(puts).toHaveLength(1);
	expect(await storedKeys()).toEqual(puts);
});
