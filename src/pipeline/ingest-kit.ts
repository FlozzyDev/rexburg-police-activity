import { env } from "cloudflare:workers";
import type { IngestDeps } from "./ingest-file";

// Shared by the ingest tests: converter text in a real report's layout, a fake server and
// converter, and reads of what was stored.
export const db = env.DB;

// Converter text in the layout of a real report: metadata, the page header running into the
// first row, and the footer.
export function reportText(report: {
	created: string;
	from: string;
	to: string;
	rows: string[];
	total?: number;
}): string {
	return [
		"# report.pdf",
		"## Metadata",
		"- PDFFormatVersion=1.7",
		`- CreationDate=D:${report.created}-07'00'`,
		"",
		"",
		"## Contents",
		"### Page 1",
		`Daily Activity ReportDate Reported BETWEEN '${report.from}' AND '${report.to}'`,
		`Total Records: ${report.total ?? report.rows.length}REXBURG POLICE DEPARTMENT25 EAST MAIN STREET`,
		"REXBURG, IDAHO 83440",
		"(208) 359-3008",
		"(208) 359-3009 FAX",
		`RPD@REXBURG.ORGPrimary Classification Synopsis${report.rows.join("\n")}`,
		"For more information about a specific item, contact the Rexburg Police Department at",
		"208.359.3000Page 1/1",
		"",
	].join("\n");
}

export const NOVEMBER_URL = "https://example.test/reports/november.pdf";
export const theft = "11/3/2026 THEFT Bicycle reported taken from a rack.";
export const accident = "11/4/2026 TRAFFIC ACCIDENT Two vehicle crash, no injuries.";
export const lockout = "11/5/2026 PUBLIC SERVICE Vehicle lockout assisted.";
export const fraud = "11/6/2026 FRAUD Phone scam reported.";

// A fake server and converter: each url serves bytes, and the converter maps bytes to text.
export function setup(served: Record<string, string>, texts: Record<string, string>) {
	const calls = { convert: 0 };
	const deps: IngestDeps = {
		db,
		bucket: env.REPORTS,
		now: () => "2026-12-16T12:00:00Z",
		fetch: (async (input: RequestInfo | URL) => {
			const body = served[String(input)];
			if (body === undefined) return new Response("not found", { status: 404 });
			return new Response(body, {
				headers: { etag: `"${body}"`, "last-modified": "Tue, 01 Dec 2026 15:00:00 GMT" },
			});
		}) as typeof fetch,
		convert: async (pdf) => {
			calls.convert++;
			const text = texts[new TextDecoder().decode(pdf)];
			if (text === undefined) throw new Error("unreadable");
			return text;
		},
	};
	return { deps, calls };
}

export async function records(): Promise<
	{ date: string; synopsis: string; source_file: string }[]
> {
	const { results } = await db
		.prepare("SELECT date, synopsis, source_file FROM records ORDER BY date, synopsis")
		.all<{ date: string; synopsis: string; source_file: string }>();
	return results;
}

export async function sha256(text: string): Promise<string> {
	const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
	return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
