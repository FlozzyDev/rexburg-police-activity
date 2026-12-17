import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
	FIRST_LOAD_LIMIT,
	firstLoad,
	foreignChunks,
	HOME_LIMIT,
	PAGES,
	readDist,
	total,
} from "./first-load";

const dist = path.join(import.meta.dirname, "..", "dist");

describe("firstLoad", () => {
	it("counts the page, what it links and the fonts its stylesheets name, not later chunks", () => {
		const files: Record<string, string> = {
			"index.html":
				'<script type="module" crossorigin src="/assets/index.js"></script><link rel="modulepreload" href="/assets/vendor.js"><link rel="stylesheet" href="/assets/index.css">',
			"assets/index.js": 'import("./StyleGuide.js")',
			"assets/vendor.js": "export {}",
			"assets/index.css":
				'@font-face{src:url(/assets/a.woff2)}@font-face{src:url("/assets/b.woff2")}',
			"assets/a.woff2": "x".repeat(1000),
			"assets/b.woff2": "y".repeat(500),
			"assets/StyleGuide.js": "z".repeat(100_000),
		};
		const assets = firstLoad((file) => Buffer.from(files[file] ?? ""));
		expect(assets.map((a) => a.file)).toEqual([
			"index.html",
			"assets/index.js",
			"assets/vendor.js",
			"assets/index.css",
			"assets/a.woff2",
			"assets/b.woff2",
		]);
		expect(assets.find((a) => a.file === "assets/a.woff2")?.bytes).toBe(1000);
	});

	it("adds the chunks and stylesheets the entry loads for one page, and no other page's", () => {
		const entry =
			'const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/Overview-a.js","assets/Ledger-b.js","assets/Overview-c.css","assets/About-d.js"])))=>i.map(i=>d[i]);' +
			"a=lazy(()=>j(()=>import(`./Overview-a.js`).then(e=>e),__vite__mapDeps([0,1,2])))," +
			"b=lazy(()=>j(()=>import(`./About-d.js`).then(e=>e),__vite__mapDeps([3])));";
		const files: Record<string, string> = {
			"index.html": '<script type="module" src="/assets/index.js"></script>',
			"assets/index.js": entry,
			"assets/Overview-c.css": "@font-face{src:url(/assets/c.woff2)}",
			"assets/c.woff2": "x".repeat(10),
		};
		const read = (file: string) => Buffer.from(files[file] ?? "");
		expect(firstLoad(read, "Overview").map((a) => a.file)).toEqual([
			"index.html",
			"assets/index.js",
			"assets/Overview-a.js",
			"assets/Ledger-b.js",
			"assets/Overview-c.css",
			"assets/c.woff2",
		]);
		expect(firstLoad(read, "About").map((a) => a.file)).toEqual([
			"index.html",
			"assets/index.js",
			"assets/About-d.js",
		]);
		expect(() => firstLoad(read, "Months")).toThrow("No chunk for the page Months");
	});

	it("keeps the built home page, with its marks, under the first-load budget", () => {
		expect(existsSync(path.join(dist, "index.html")), "build the site first: pnpm build:web").toBe(
			true,
		);
		const assets = firstLoad(readDist(dist), "Overview");
		expect(assets.some((a) => /assets\/Overview-.*\.js$/.test(a.file))).toBe(true);
		expect(assets.some((a) => a.file.endsWith(".woff2"))).toBe(true);
		expect(total(assets)).toBeLessThanOrEqual(FIRST_LOAD_LIMIT);
	});

	it("names another route's chunk in a page's first load", () => {
		const assets = [
			{ file: "assets/Month-a.js", bytes: 1 },
			{ file: "assets/Months-b.js", bytes: 1 },
			{ file: "assets/Ledger-c.js", bytes: 1 },
		];
		expect(foreignChunks(assets, "Month")).toEqual(["assets/Months-b.js"]);
		expect(foreignChunks(assets, "Months")).toEqual(["assets/Month-a.js"]);
	});

	it("keeps the home page under its own limit and every route under the budget, alone", () => {
		const read = readDist(dist);
		expect(total(firstLoad(read, "Overview"))).toBeLessThanOrEqual(HOME_LIMIT);
		for (const page of PAGES) {
			const assets = firstLoad(read, page);
			expect(total(assets), page).toBeLessThanOrEqual(FIRST_LOAD_LIMIT);
			expect(foreignChunks(assets, page), page).toEqual([]);
		}
	});
});
