import {
	getMonths,
	getSourceFile,
	replaceMonths,
	type SourceFile,
	upsertSourceFile,
} from "../db/store";
import { type FilePlan, planFile } from "../ingest/apply";
import { keptDates } from "../ingest/merge";
import { parseReport } from "../ingest/parse";

export const MAX_PDF_BYTES = 20 * 1024 * 1024;

export type IngestDeps = {
	db: D1Database;
	bucket: R2Bucket;
	convert: (pdf: ArrayBuffer) => Promise<string>;
	fetch: typeof fetch;
	now: () => string;
};

export type IngestResult =
	| { outcome: "unchanged" }
	| {
			outcome: "ok";
			added: number;
			removed: number;
			months: string[];
			skipped: FilePlan["skipped"];
			outOfPlace: FilePlan["outOfPlace"];
			notes: string[];
	  }
	| { outcome: "refused"; problems: string[] }
	| { outcome: "failed"; message: string };

export async function ingestFile(
	deps: IngestDeps,
	source: { url: string; label: string },
): Promise<IngestResult> {
	let response: Response;
	let pdf: ArrayBuffer;
	try {
		response = await deps.fetch(source.url);
		if (!response.ok) return failed(`Download failed: HTTP ${response.status}`);
		const read = await readCapped(response, MAX_PDF_BYTES);
		if (read === null) return failed("Download refused: the file is larger than 20 MB");
		pdf = read;
	} catch (error) {
		return failed(`Download failed: ${messageOf(error)}`);
	}

	const sha256 = hex(await crypto.subtle.digest("SHA-256", pdf));
	const known = await getSourceFile(deps.db, source.url);
	const now = deps.now();
	if (known && known.sha256 === sha256 && known.status === "ok") {
		await upsertSourceFile(deps.db, {
			...known,
			etag: response.headers.get("etag") ?? known.etag,
			lastModified: response.headers.get("last-modified") ?? known.lastModified,
			lastChecked: now,
		});
		return { outcome: "unchanged" };
	}

	const r2Key = `reports/${sha256}.pdf`;
	if ((await deps.bucket.head(r2Key)) === null)
		await deps.bucket.put(r2Key, pdf, { httpMetadata: { contentType: "application/pdf" } });

	let text: string;
	try {
		text = await deps.convert(pdf);
	} catch (error) {
		return failed(`Conversion failed: ${messageOf(error)}`);
	}

	const parsed = parseReport(text);
	const file = {
		name: source.url,
		created: parsed.created,
		range: parsed.range,
		records: parsed.records,
	};
	const dates = keptDates(file);
	const row: SourceFile = {
		url: source.url,
		label: source.label,
		etag: response.headers.get("etag"),
		lastModified: response.headers.get("last-modified"),
		sha256,
		created: parsed.created,
		rangeFrom: parsed.range?.from ?? null,
		rangeTo: parsed.range?.to ?? null,
		statedTotal: parsed.statedTotal,
		firstDate: dates?.first ?? null,
		lastDate: dates?.last ?? null,
		newClassifications: parsed.newClassifications,
		possibleClassifications: parsed.possibleClassifications,
		markedDuplicates: 0,
		r2Key,
		firstSeen: known?.firstSeen ?? now,
		lastChecked: now,
		status: "ok",
	};

	const problems =
		parsed.records.length === 0 ? [...parsed.problems, "No records in the text"] : parsed.problems;
	if (problems.length > 0) {
		// When D1 holds rows from an earlier good revision, the row goes on describing them; only
		// the validators move on, so the same refused revision is not fetched again. A row already
		// refused still describes them if a month is still supplied from this url.
		const describesRows =
			known?.status === "ok" ||
			(known !== null &&
				[...(await getMonths(deps.db)).values()].some((m) => m.sourceFile === source.url));
		// A refused file stores no rows, so a row describing only it claims no dates either.
		const refused =
			known && describesRows
				? { ...known, etag: row.etag, lastModified: row.lastModified, lastChecked: now }
				: {
						...row,
						firstDate: null,
						lastDate: null,
						newClassifications: [],
						possibleClassifications: [],
					};
		await upsertSourceFile(deps.db, { ...refused, status: "refused" });
		return { outcome: "refused", problems };
	}

	const plan = planFile(file, await getMonths(deps.db));
	let markedDuplicates = 0;
	for (const count of plan.setAside.values()) markedDuplicates += count;
	const { added, removed } = await replaceMonths(
		deps.db,
		{ name: file.name, created: parsed.created },
		plan.replace,
		plan.setAside,
	);
	await upsertSourceFile(deps.db, { ...row, markedDuplicates });
	return {
		outcome: "ok",
		added,
		removed,
		months: [...plan.replace.keys()].sort(),
		skipped: plan.skipped,
		outOfPlace: plan.outOfPlace,
		notes: parsed.notes,
	};
}

// Null when the stated length or the bytes read pass the limit; reading stops there.
async function readCapped(response: Response, limit: number): Promise<ArrayBuffer | null> {
	if (Number(response.headers.get("content-length") ?? 0) > limit) {
		await response.body?.cancel();
		return null;
	}
	if (response.body === null) return new ArrayBuffer(0);
	const reader = response.body.getReader();
	const chunks: Uint8Array[] = [];
	let size = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		size += value.byteLength;
		if (size > limit) {
			await reader.cancel();
			return null;
		}
		chunks.push(value);
	}
	const bytes = new Uint8Array(size);
	let at = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, at);
		at += chunk.byteLength;
	}
	return bytes.buffer;
}

function failed(message: string): IngestResult {
	return { outcome: "failed", message };
}

function messageOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

function hex(buffer: ArrayBuffer): string {
	return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
