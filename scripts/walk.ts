// Walks the built site in a real browser and lists what does not hold: run it against a local
// server (`wrangler dev --local` over a seeded database), `pnpm walk http://127.0.0.1:8787`, or
// `pnpm walk http://127.0.0.1:8787 explore` for the visits named explore....
// Not part of the check: it needs a running server and takes minutes.
import { writeFileSync } from "node:fs";
import path from "node:path";
import { type Browser, chromium, type Page } from "playwright";

type Visit = {
	name: string;
	path: string;
	// Done after the page settles and before the checks.
	act?: (page: Page) => Promise<void>;
	// Requests that are meant to fail here, by path.
	expected404?: RegExp;
};

// Phones (and one on its side) and tablets are touch screens; laptops and desktops are not.
const VIEWPORTS = [
	{ width: 360, height: 640, touch: true },
	{ width: 390, height: 844, touch: true },
	{ width: 844, height: 390, touch: true },
	{ width: 768, height: 1024, touch: true },
	{ width: 1024, height: 768, touch: true },
	{ width: 1366, height: 768, touch: false },
	{ width: 1440, height: 900, touch: false },
	{ width: 1280, height: 800, touch: false },
	{ width: 1920, height: 1080, touch: false },
] as const;
const THEMES = ["light", "dark"] as const;
// The dark theme is walked at one phone and one desktop size.
const DARK_AT = [390, 1280];
const TAP = 44;
const MAX_TABS = 400;
const SHIFT_LIMIT = 0.1;
// Reader-facing spellings this site writes the American way.
const BRITISH =
	/\b(colours?|centred?|centres|behaviours?|neighbours?|organis\w+|recognis\w+|summaris\w+|licence|offences?|labelled|cancelled|travell\w+|favour\w*|analyse[ds]?|whilst|grey)\b/i;

const click = (name: string | RegExp) => async (page: Page) => {
	await page.getByRole("button", { name }).first().click();
	await page.waitForTimeout(900);
};

const VISITS: Visit[] = [
	{ name: "overview", path: "/" },
	{
		name: "overview-raised",
		path: "/",
		act: async (page) => {
			await page.evaluate(
				`document.querySelector('[data-step="0"]')?.scrollIntoView({ block: "center" })`,
			);
			await page.waitForTimeout(1200);
			const raise = page.getByRole("button", { name: "Raise" });
			if (await raise.isVisible()) {
				await raise.click();
				await page.waitForTimeout(3500);
				await page.getByRole("button", { name: "Flatten" }).click();
				await page.waitForTimeout(1500);
			}
		},
	},
	{ name: "explore", path: "/explore" },
	{ name: "explore-all", path: "/explore", act: click(/^All/) },
	{ name: "explore-2024", path: "/explore", act: click(/^2024/) },
	{ name: "explore-90", path: "/explore", act: click(/^Last 90 days/) },
	{ name: "explore-30", path: "/explore", act: click(/^Last 30 days/) },
	{ name: "explore-month", path: "/explore", act: click(/^This month so far/) },
	{ name: "explore-brushed", path: "/explore?from=2026-03-02&to=2026-05-17" },
	{ name: "explore-classification", path: "/explore?classification=THEFT" },
	{ name: "explore-search", path: "/explore?q=bicycle" },
	{ name: "explore-none", path: "/explore?q=zzzqqq" },
	{
		name: "explore-compare",
		path: "/explore?from=2026-01-01&to=2026-12-31&cfrom=2024-01-01&cto=2024-12-31",
	},
	{
		name: "explore-compare-options",
		path: "/explore?from=2026-10-01&to=2026-10-31",
		act: async (page) => {
			await click(/^Compare with another period/)(page);
			const options = page.locator(
				'[aria-labelledby="explore-period-b"] button[aria-pressed]:not(:disabled)',
			);
			for (let i = 0; i < (await options.count()); i++) {
				await options.nth(i).click();
				await page.waitForTimeout(700);
			}
		},
	},
	{
		name: "explore-download",
		path: "/explore?from=2026-12-01",
		act: async (page) => {
			await Promise.all([
				page.waitForEvent("download", { timeout: 15000 }),
				page.getByRole("button", { name: "as CSV" }).click(),
			]);
		},
	},
	{ name: "guide", path: "/guide" },
	{
		name: "guide-filter",
		path: "/guide",
		act: async (page) => {
			await page.getByLabel("Find a classification").fill("theft");
			await page.waitForTimeout(600);
		},
	},
	{ name: "guide-anchor", path: "/guide#group-traffic" },
	{ name: "guide-rare", path: "/guide?q=arson" },
	{ name: "months", path: "/months" },
	{ name: "month-full", path: "/months/2026-11" },
	{ name: "month-partial", path: "/months/2026-12" },
	{ name: "month-unknown", path: "/months/2025-06", expected404: /\/api\/months\/2025-06$/ },
	{
		name: "data",
		path: "/data",
		act: async (page) => {
			const shows = page.getByRole("button", { name: /^Show example/ });
			for (let i = 0; i < (await shows.count()); i++) {
				await shows.nth(i).click();
				await page.waitForTimeout(500);
			}
		},
	},
	{
		name: "data-download",
		path: "/data",
		act: async (page) => {
			await Promise.all([
				page.waitForEvent("download", { timeout: 30000 }),
				page
					.getByRole("button", { name: /as CSV$/ })
					.first()
					.click(),
			]);
		},
	},
	{ name: "about", path: "/about" },
	{ name: "about-index", path: "/about#path" },
	{ name: "not-found", path: "/no-such-page" },
];

type Failure = { where: string; what: string };

type Seen = { problems: string[]; text: string; title: string };
type Stop = { id: string; ring: number; shadow: boolean; onScreen: boolean; backwards: boolean };

// The page's own half is scripts/walk-page.js, called by name.
const inPage = <T>(page: Page, call: string): Promise<T> => page.evaluate(`window.__walk.${call}`);

// Tabs through the whole page: every stop is on screen with a focus ring of 2px or more, and the
// stops follow the document's order.
async function keyboard(page: Page): Promise<string[]> {
	const problems: string[] = [];
	await inPage(page, "restart()");
	let first: string | null = null;
	for (let i = 0; i < MAX_TABS; i++) {
		await page.keyboard.press("Tab");
		await inPage(page, "settle()");
		const stop = await inPage<Stop | null>(page, "stop()");
		if (!stop || stop.id === first) break;
		first ??= stop.id;
		if (!stop.onScreen) problems.push(`focus: ${stop.id} is off screen when focused`);
		if (stop.ring < 2 && !stop.shadow) problems.push(`focus: ${stop.id} has no visible ring`);
		if (stop.backwards) problems.push(`focus: ${stop.id} comes before the stop before it`);
	}
	return problems;
}

async function walkOne(
	browser: Browser,
	base: string,
	visit: Visit,
	viewport: (typeof VIEWPORTS)[number],
	theme: (typeof THEMES)[number],
	withKeys: boolean,
): Promise<{ failures: Failure[]; text: string; title: string }> {
	const where = `${visit.name} ${viewport.width}x${viewport.height} ${theme}`;
	const failures: Failure[] = [];
	const fail = (what: string) => failures.push({ where, what });
	const context = await browser.newContext({
		viewport: { width: viewport.width, height: viewport.height },
		hasTouch: viewport.touch,
		isMobile: viewport.touch && viewport.width < 900,
		colorScheme: theme,
		acceptDownloads: true,
	});
	const page = await context.newPage();
	await page.addInitScript({ path: path.join(import.meta.dirname, "walk-page.js") });
	page.on("console", (m) => {
		if (m.type() === "error" && !/status of (404|429)/.test(m.text())) fail(`console: ${m.text()}`);
	});
	page.on("pageerror", (e) => fail(`error: ${e.message}`));
	page.on("response", (r) => {
		const url = new URL(r.url());
		// 429 is the local rate limit answering the walk's own pace, not the page.
		if (r.status() >= 400 && r.status() !== 429 && !visit.expected404?.test(url.pathname))
			fail(`request: ${r.status()} ${url.pathname}`);
	});
	page.on("requestfailed", (r) => {
		if (!/ERR_ABORTED/.test(r.failure()?.errorText ?? ""))
			fail(`request: ${r.failure()?.errorText} ${r.url()}`);
	});
	try {
		await page.goto(base + visit.path, { waitUntil: "networkidle" });
		await page.waitForTimeout(800);
		const shift = await inPage<number>(page, "shift()");
		if (shift > SHIFT_LIMIT)
			fail(
				`shift: layout shifted ${shift.toFixed(3)} while loading (${await inPage<string>(page, "movers()")})`,
			);
		await visit.act?.(page);
		// Scroll through once, so what draws when in view has drawn.
		const height = await page.evaluate<number>("document.documentElement.scrollHeight");
		for (let y = 0; y < height; y += viewport.height * 0.8) {
			await page.evaluate(`window.scrollTo(0, ${y})`);
			await page.waitForTimeout(60);
		}
		await page.waitForTimeout(400);
		const seen = await inPage<Seen>(page, `inspect(${viewport.touch}, ${TAP})`);
		for (const p of seen.problems) fail(p);
		const british = seen.text.match(BRITISH);
		if (british) fail(`words: "${british[0]}" is spelled the British way`);
		if (!/ – Rexburg Police Activity$|^Rexburg Police Activity$/.test(seen.title))
			fail(`title: "${seen.title}"`);
		if (withKeys) for (const p of await keyboard(page)) fail(p);
		const csp = await inPage<string[]>(page, "csp()");
		for (const v of csp) fail(`csp: ${v}`);
		return { failures, text: seen.text, title: seen.title };
	} catch (e) {
		fail(`walk: ${e instanceof Error ? e.message.split("\n")[0] : String(e)}`);
		return { failures, text: "", title: "" };
	} finally {
		await context.close();
	}
}

// Every section in the header's order, then back again: each change lands on a page with its
// own title and puts focus on that page's headline.
async function transitions(browser: Browser, base: string): Promise<Failure[]> {
	const failures: Failure[] = [];
	const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
	const page = await context.newPage();
	page.on("pageerror", (e) => failures.push({ where: "transitions", what: `error: ${e.message}` }));
	const labels = ["Explore", "Field guide", "Months", "Data", "About", "Overview"];
	await page.goto(`${base}/`, { waitUntil: "networkidle" });
	const titles: string[] = [await page.title()];
	for (const label of labels) {
		await page.getByRole("navigation").getByRole("link", { name: label, exact: true }).click();
		await page.waitForTimeout(1200);
		titles.push(await page.title());
		const focus = await page.evaluate<string>('document.activeElement?.tagName ?? ""');
		if (focus !== "H1")
			failures.push({ where: `transitions to ${label}`, what: `focus on ${focus}, not the h1` });
	}
	for (let i = labels.length - 1; i >= 0; i--) {
		await page.goBack();
		await page.waitForTimeout(1200);
		if ((await page.title()) !== titles[i])
			failures.push({
				where: `transitions back to ${titles[i]}`,
				what: `title is "${await page.title()}"`,
			});
	}
	await context.close();
	return failures;
}

async function main() {
	const base = (process.argv[2] ?? "http://127.0.0.1:8787").replace(/\/$/, "");
	// A second argument walks only the visits whose names start with it, to recheck one page.
	const only = process.argv[3];
	const visits = only ? VISITS.filter((v) => v.name.startsWith(only)) : VISITS;
	const browser = await chromium.launch();
	const failures: Failure[] = [];
	const jobs: (() => Promise<void>)[] = [];
	for (const visit of visits)
		for (const viewport of VIEWPORTS)
			for (const theme of THEMES) {
				if (theme === "dark" && !DARK_AT.includes(viewport.width)) continue;
				const keys = theme === "light" && DARK_AT.includes(viewport.width);
				jobs.push(async () => {
					const result = await walkOne(browser, base, visit, viewport, theme, keys);
					failures.push(...result.failures);
				});
			}
	let next = 0;
	const worker = async () => {
		while (next < jobs.length) await jobs[next++]?.();
	};
	await Promise.all([worker(), worker(), worker(), worker()]);
	if (!only) failures.push(...(await transitions(browser, base)));
	await browser.close();

	const lines = [
		`Walked ${visits.length} pages at ${VIEWPORTS.length} sizes (dark at ${DARK_AT.join(" and ")}): ${failures.length} failures.`,
		...failures.sort((a, b) => a.where.localeCompare(b.where)).map((f) => `${f.where}: ${f.what}`),
	];
	const report = path.join(import.meta.dirname, "..", "walk-report.txt");
	writeFileSync(report, `${lines.join("\n")}\n`);
	console.log(lines.join("\n"));
	console.log(`Report: ${report}`);
	process.exitCode = failures.length > 0 ? 1 : 0;
}

await main();
