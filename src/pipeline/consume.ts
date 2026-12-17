import { clearSnapshots } from "../db/snapshots";
import { logRun, type RunResult } from "../db/store";
import type { ReportLink } from "../ingest/discover";
import { type IngestDeps, type IngestResult, ingestFile } from "./ingest-file";

export type IngestMessage = { body: ReportLink; ack: () => void; retry: () => void };

// One queued file: ingest it, record the run, then ack, or retry when the failure may pass.
export async function consume(deps: IngestDeps, message: IngestMessage): Promise<IngestResult> {
	const started = deps.now();
	const result = await ingestFile(deps, message.body);
	await logRun(deps.db, {
		started,
		fileUrl: message.body.url,
		...runResult(result),
		finished: deps.now(),
	});
	if (result.outcome === "ok") await clearSnapshots(deps.db, deps.now());
	if (result.outcome === "failed") message.retry();
	else message.ack();
	return result;
}

function runResult(result: IngestResult): Omit<RunResult, "finished"> {
	switch (result.outcome) {
		case "ok":
			return {
				outcome: "ok",
				added: result.added,
				removed: result.removed,
				problems: [],
				notes: [
					...result.notes,
					...result.skipped.map((s) => `${s.month} not replaced: ${s.reason}`),
					...result.outOfPlace.map((o) => `Row dated ${o.record.date} set aside: ${o.reason}`),
				],
			};
		case "unchanged":
			return { outcome: "nothing new", added: 0, removed: 0, problems: [], notes: [] };
		case "refused":
			return { outcome: "refused", added: 0, removed: 0, problems: result.problems, notes: [] };
		case "failed":
			return { outcome: "failed", added: 0, removed: 0, problems: [result.message], notes: [] };
	}
}
