import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

// Where the site is served. A deployment sets SITE_URL; the placeholder is the one docs/security.md uses.
export const DEFAULT_ORIGIN = "https://rexburg-police-activity.example.workers.dev";

const FIXED = ["/", "/explore", "/guide", "/months", "/data", "/about"];

// The months that have reports, oldest first, from the dataset the seed is built from; none when
// the local data folder is not there (a clean clone), and the sitemap then lists the fixed routes.
export function datasetMonths(root: string): string[] {
	const file = path.join(root, "data", "dataset.json");
	if (!existsSync(file)) return [];
	const rows: { date: string }[] = JSON.parse(readFileSync(file, "utf8"));
	return [...new Set(rows.map((r) => r.date.slice(0, 7)))].sort();
}

export function sitemap(origin: string, months: readonly string[]): string {
	const urls = [...FIXED, ...months.map((m) => `/months/${m}`)];
	return [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
		...urls.map((u) => `  <url><loc>${origin}${u}</loc></url>`),
		"</urlset>",
		"",
	].join("\n");
}

export function robots(origin: string): string {
	return `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`;
}
