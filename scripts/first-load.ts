import { readFileSync } from "node:fs";
import path from "node:path";
import { brotliCompressSync, constants } from "node:zlib";

// web/DESIGN.md: the first load stays under 250 KB compressed before the reports arrive.
export const FIRST_LOAD_LIMIT = 250_000;

// The home page is held tighter than the budget, so the marks keep room to grow.
export const HOME_LIMIT = 240_000;

// Every route's own chunk, by the name Vite gives it (web/src/App.tsx).
export const PAGES = ["Overview", "Explore", "Guide", "Months", "Month", "Data", "About"] as const;

export type Asset = { file: string; bytes: number };

// The files the entry script fetches for one page's chunk: Vite lists every chunk and stylesheet
// once (`m.f=[...]`) and each page's import names the ones it needs by index.
function pageFiles(entry: string, page: string): string[] {
	const listed = entry.match(/m\.f=\[([^\]]*)\]/)?.[1];
	if (!listed) return [];
	const files = [...listed.matchAll(/["'`]([^"'`]+)["'`]/g)].map((m) => m[1] as string);
	const call = new RegExp(
		`import\\(["'\`]\\./${page}-[\\w-]+\\.js["'\`]\\)[^;]*?__vite__mapDeps\\(\\[([\\d,]+)\\]\\)`,
	);
	const indices = entry.match(call)?.[1];
	if (!indices) throw new Error(`No chunk for the page ${page} in the entry script`);
	return indices.split(",").map((i) => files[Number(i)] as string);
}

// What the browser fetches before a page can show itself: the HTML, the entry script and the
// scripts and stylesheets the HTML links, with `page`, the chunks and stylesheets the entry loads
// for that page, and every font the stylesheets name. Text is counted as brotli sends it; fonts
// are woff2, already compressed, and count as they are. A chunk another page or a later action
// loads (the style guide, the 3D view) is not counted.
const squeezed = new WeakMap<(file: string) => Buffer, Map<string, number>>();

export function firstLoad(read: (file: string) => Buffer, page?: string): Asset[] {
	const html = read("index.html");
	const text = html.toString("utf8");
	const linked = [
		...text.matchAll(/<script[^>]*\ssrc="\/([^"]+)"/g),
		...text.matchAll(/<link[^>]*\shref="\/([^"]+\.(?:js|css))"/g),
	].map((m) => m[1] as string);
	const chunks = page
		? linked
				.filter((file) => file.endsWith(".js"))
				.flatMap((file) => pageFiles(read(file).toString("utf8"), page))
		: [];
	const files = [...new Set([...linked, ...chunks])];
	const fonts = files
		.filter((file) => file.endsWith(".css"))
		.flatMap((file) =>
			[
				...read(file)
					.toString("utf8")
					.matchAll(/url\(["']?\/([^"')]+\.woff2)["']?\)/g),
			].map((m) => m[1] as string),
		);
	const squeeze = (file: string) => {
		// Brotli at quality 11 is slow and the routes share their files: each is squeezed once.
		const known = squeezed.get(read) ?? new Map<string, number>();
		squeezed.set(read, known);
		const size =
			known.get(file) ??
			brotliCompressSync(read(file), { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
		known.set(file, size);
		return size;
	};
	return [
		{ file: "index.html", bytes: squeeze("index.html") },
		...files.map((file) => ({ file, bytes: squeeze(file) })),
		...[...new Set(fonts)].map((file) => ({ file, bytes: read(file).length })),
	];
}

export function total(assets: readonly Asset[]): number {
	return assets.reduce((sum, a) => sum + a.bytes, 0);
}

// The chunks of other routes that loading `page` would fetch; none, when every route is split.
export function foreignChunks(assets: readonly Asset[], page: string): string[] {
	const others = PAGES.filter((p) => p !== page);
	return assets
		.map((a) => a.file)
		.filter((file) =>
			others.some((p) => new RegExp(`^assets/${p}-[\\w-]+\\.(?:js|css)$`).test(file)),
		);
}

export function readDist(dist: string): (file: string) => Buffer {
	return (file) => readFileSync(path.join(dist, file));
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
	const read = readDist(path.join(import.meta.dirname, "..", "dist"));
	for (const page of PAGES) {
		const assets = firstLoad(read, page);
		const limit = page === "Overview" ? HOME_LIMIT : FIRST_LOAD_LIMIT;
		const foreign = foreignChunks(assets, page);
		console.log(`${page}:`);
		for (const a of assets) console.log(`${String(a.bytes).padStart(8)}  ${a.file}`);
		console.log(`${String(total(assets)).padStart(8)}  total (limit ${limit})`);
		if (foreign.length > 0) console.log(`  also loads: ${foreign.join(", ")}`);
	}
}
