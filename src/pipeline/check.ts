import { lastFileOutcomes, listSourceFiles, logRun, type SourceFile } from "../db/store";
import { findReports, labelMonth, previousMonth, type ReportLink } from "../ingest/discover";

export const USER_AGENT = "rexburg-police-activity (unofficial public-data reader)";

export function withUserAgent(fetcher: typeof fetch): typeof fetch {
	return (input, init) => {
		const headers = new Headers(init?.headers);
		headers.set("user-agent", USER_AGENT);
		return fetcher(input, { ...init, headers });
	};
}

// Each HEAD follows the page's short link to the file, two hops (one link has three), so the page
// plus 18 HEADs stays under 40 outgoing requests. The page lists 14 files today; any past the
// limit are treated as if the server gave no validators.
const HEAD_LIMIT = 18;

// The most files one check sends to be stored. The page lists 14; any more wait for the next week.
export const MAX_QUEUED = 20;

export type CheckDeps = {
	db: D1Database;
	fetch: typeof fetch;
	now: () => string;
	enqueue: (source: ReportLink) => Promise<void>;
};

export type Queued = ReportLink & { why: string };

export type CheckResult = { found: number; queued: Queued[] };

// Records the check as a run with no file url: "failed" when the page gives nothing to go on
// (never read as "all reports removed"), else "nothing new" or "ok".
export async function checkForNew(deps: CheckDeps, pageUrl: string): Promise<CheckResult> {
	const started = deps.now();
	const fetcher = withUserAgent(deps.fetch);
	const finish = async (outcome: "ok" | "nothing new" | "failed", problems: string[]) =>
		logRun(deps.db, {
			started,
			finished: deps.now(),
			fileUrl: null,
			outcome,
			added: 0,
			removed: 0,
			problems,
			notes: [],
		});

	let html: string;
	try {
		const response = await fetcher(pageUrl);
		if (!response.ok) {
			await finish("failed", [`City page answered HTTP ${response.status}`]);
			return { found: 0, queued: [] };
		}
		html = await response.text();
	} catch (error) {
		await finish("failed", [`City page could not be fetched: ${messageOf(error)}`]);
		return { found: 0, queued: [] };
	}

	const reports = findReports(html, pageUrl);
	if (reports.length === 0) {
		await finish("failed", ["No report links found on the city page"]);
		return { found: 0, queued: [] };
	}

	const [files, outcomes] = await Promise.all([
		listSourceFiles(deps.db),
		lastFileOutcomes(deps.db),
	]);
	const known = new Map(files.map((f) => [f.url, f]));
	const month = started.slice(0, 7);
	const recent = new Set([month, previousMonth(month)]);

	const queued: Queued[] = [];
	let heads = 0;
	for (const report of reports) {
		const stored = known.get(report.url);
		let why: string | null;
		if (!stored) why = "new";
		else if (outcomes.get(report.url) === "failed") why = "last attempt failed";
		else {
			const validators = heads < HEAD_LIMIT ? await head(fetcher, report.url) : null;
			heads++;
			why = reasonToQueue(stored, validators, recent.has(labelMonth(report.label) ?? ""));
		}
		if (why) queued.push({ ...report, why });
	}

	queued.splice(MAX_QUEUED);
	for (const { url, label } of queued) await deps.enqueue({ url, label });
	await finish(queued.length > 0 ? "ok" : "nothing new", []);
	return { found: reports.length, queued };
}

type Validators = { etag: string | null; lastModified: string | null };

function reasonToQueue(
	stored: SourceFile,
	validators: Validators | null,
	recentMonth: boolean,
): string | null {
	if (validators && (validators.etag || validators.lastModified)) {
		if (validators.etag && opaque(validators.etag) !== opaque(stored.etag)) return "ETag changed";
		if (validators.lastModified && validators.lastModified !== stored.lastModified)
			return "Last-Modified changed";
		return null;
	}
	if (stored.status !== "refused" && recentMonth) return "recent month, no validators";
	return null;
}

// The city's file host marks the same ETag weak (W/) or strong depending on whether the answer was
// compressed, so tags are compared weakly (RFC 9110 8.8.3.2).
function opaque(etag: string | null): string | null {
	return etag?.replace(/^W\//, "") ?? null;
}

async function head(fetcher: typeof fetch, url: string): Promise<Validators | null> {
	try {
		const response = await fetcher(url, { method: "HEAD" });
		if (!response.ok) return null;
		return {
			etag: response.headers.get("etag"),
			lastModified: response.headers.get("last-modified"),
		};
	} catch {
		return null;
	}
}

function messageOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}
