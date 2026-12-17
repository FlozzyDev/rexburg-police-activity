import { readFileSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { USER_AGENT } from "../src/pipeline/check";

// Asks the city's server for each seed file's ETag and Last-Modified, one HEAD at a time, so the
// first load starts with the validators the weekly check compares against.
const FILE = "scripts/seed-sources.json";
const PAUSE_MS = 1000;

type Source = { name: string; url: string; label: string; etag?: string; lastModified?: string };

const sources: Source[] = JSON.parse(readFileSync(FILE, "utf8"));
const missing: string[] = [];
for (const [i, source] of sources.entries()) {
	if (i > 0) await sleep(PAUSE_MS);
	const response = await fetch(source.url, {
		method: "HEAD",
		redirect: "follow",
		headers: { "user-agent": USER_AGENT },
	});
	const etag = response.headers.get("etag");
	const lastModified = response.headers.get("last-modified");
	if (!response.ok || !etag || !lastModified)
		missing.push(`${source.name} (HTTP ${response.status})`);
	if (etag) source.etag = etag;
	else delete source.etag;
	if (lastModified) source.lastModified = lastModified;
	else delete source.lastModified;
	console.log(`${source.name}: ${etag ?? "no ETag"}, ${lastModified ?? "no Last-Modified"}`);
}

writeFileSync(FILE, `${JSON.stringify(sources, null, "\t")}\n`);
if (missing.length > 0) {
	console.error(`No validators for: ${missing.join(", ")}`);
	process.exit(1);
}
