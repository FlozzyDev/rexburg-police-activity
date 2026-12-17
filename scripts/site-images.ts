// Draws the favicon and the social image from the reports themselves, as SVG, and rasterizes them
// with Playwright into web/public/. Run by hand when the data changes: `tsx scripts/site-images.ts`.
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { GROUPS, type GroupId, groupOf } from "../src/ingest/groups";
import { dayNumber, weekdayOf } from "../web/src/ledger/dates";
import { MONTHS } from "../web/src/lib/format";

export type Palette = {
	page: string;
	ink: string;
	secondary: string;
	groups: Record<GroupId, string>;
};

// The light theme's colours, read from the tokens so the images never drift from the site.
export function lightPalette(tokens: string): Palette {
	const light = (name: string) => {
		const value = tokens.match(new RegExp(`--${name}:\\s*light-dark\\((#[0-9a-f]{6})`, "i"))?.[1];
		if (!value) throw new Error(`No light value for --${name} in tokens.css`);
		return value;
	};
	return {
		page: light("color-page"),
		ink: light("color-ink"),
		secondary: light("color-ink-secondary"),
		groups: Object.fromEntries(GROUPS.map((g) => [g.id, light(`data-${g.id}`)])) as Record<
			GroupId,
			string
		>,
	};
}

// `n` marks shared between the groups by their counts (largest remainder), in the fixed order.
export function shareMarks(counts: Record<GroupId, number>, n: number): GroupId[] {
	const total = GROUPS.reduce((sum, g) => sum + counts[g.id], 0);
	const exact = GROUPS.map((g) => ({ id: g.id, value: (counts[g.id] / total) * n }));
	const whole = exact.map((e) => ({ ...e, marks: Math.floor(e.value) }));
	let left = n - whole.reduce((sum, e) => sum + e.marks, 0);
	for (const e of [...whole].sort((a, b) => b.value - b.marks - (a.value - a.marks))) {
		if (left <= 0) break;
		e.marks += 1;
		left -= 1;
	}
	return whole.flatMap((e) => Array.from({ length: e.marks }, () => e.id));
}

type Row = { date: string; classification: string };

// Four by four marks, coloured in the shares of all the reports, on the paper.
export function faviconSvg(rows: readonly Row[], palette: Palette): string {
	const counts = Object.fromEntries(GROUPS.map((g) => [g.id, 0])) as Record<GroupId, number>;
	for (const r of rows) counts[groupOf(r.classification)] += 1;
	const marks = shareMarks(counts, 16).map((id, i) => {
		const x = 2 + (i % 4) * 7;
		const y = 2 + Math.floor(i / 4) * 7;
		return `<rect x="${x}" y="${y}" width="6" height="6" rx="1" fill="${palette.groups[id]}"/>`;
	});
	return [
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">',
		"<title>Rexburg Police Activity</title>",
		`<rect width="32" height="32" fill="${palette.page}"/>`,
		...marks,
		"</svg>",
		"",
	].join("\n");
}

const W = 1200;
const H = 630;
const LEFT = 64;
const RIGHT = W - 64;
const PITCH = 3;
const MARK = 2;
const ACROSS = 6;
const DAY_ROWS = 6;

const fmt = (n: number) => n.toLocaleString("en-US");
const longDate = (date: string) =>
	`${Number(date.slice(8))} ${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;

// The site's name over the calendar wall of every report: weeks across, weekdays down, a day's
// marks in group order, the unpublished year as a hatched band.
export function socialSvg(rows: readonly Row[], palette: Palette): string {
	const years = [...new Set(rows.map((r) => Number(r.date.slice(0, 4))))].sort();
	const first = years[0] ?? 0;
	const last = years[years.length - 1] ?? 0;
	const byDay = new Map<string, GroupId[]>();
	for (const r of rows) {
		const list = byDay.get(r.date) ?? [];
		list.push(groupOf(r.classification));
		byDay.set(r.date, list);
	}
	const rank = new Map(GROUPS.map((g, i) => [g.id, i]));
	// Six rows of marks to a day; a day with more than six across squeezes them closer.
	const cellH = DAY_ROWS * PITCH + 3;
	const colW = (RIGHT - LEFT - 40) / 53;
	const parts: string[] = [];
	let y = 236;
	for (let year = first; year <= last; year++) {
		if (!years.includes(year)) {
			parts.push(
				`<rect x="${LEFT + 40}" y="${y}" width="${RIGHT - LEFT - 40}" height="26" fill="url(#hatch)"/>`,
				`<rect x="${LEFT + 48}" y="${y + 5}" width="150" height="16" fill="${palette.page}"/>`,
				`<text x="${LEFT + 52}" y="${y + 17}" class="mono" fill="${palette.ink}">${year} not published</text>`,
			);
			y += 26 + 14;
			continue;
		}
		parts.push(`<text x="${LEFT}" y="${y + 12}" class="mono" fill="${palette.ink}">${year}</text>`);
		const jan1 = dayNumber(`${year}-01-01`);
		const sunday = jan1 - weekdayOf(jan1);
		for (const [date, groups] of byDay) {
			if (Number(date.slice(0, 4)) !== year) continue;
			const day = dayNumber(date);
			const x0 = LEFT + 40 + Math.floor((day - sunday) / 7) * colW;
			const y0 = y + weekdayOf(day) * cellH;
			groups
				.sort((a, b) => (rank.get(a) ?? 0) - (rank.get(b) ?? 0))
				.forEach((id, i, all) => {
					const across = Math.max(ACROSS, Math.ceil(all.length / DAY_ROWS));
					const x = x0 + (i % across) * ((ACROSS * PITCH) / across);
					const top = y0 + Math.floor(i / across) * PITCH;
					parts.push(
						`<rect x="${x.toFixed(1)}" y="${top}" width="${MARK}" height="${MARK}" fill="${palette.groups[id]}"/>`,
					);
				});
		}
		y += 7 * cellH + 14;
	}
	const dates = rows.map((r) => r.date).sort();
	const firstDate = dates[0] ?? "";
	const lastDate = dates[dates.length - 1] ?? "";
	return [
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`,
		"<defs>",
		`<pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="${palette.page}"/><line x1="0" y1="0" x2="0" y2="6" stroke="${palette.secondary}" stroke-opacity="0.5" stroke-width="1"/></pattern>`,
		"<style>.display{font-family:'Big Shoulders Display';font-weight:900;text-transform:uppercase}.mono{font-family:'IBM Plex Mono';font-size:14px;letter-spacing:0.04em}</style>",
		"</defs>",
		`<rect width="${W}" height="${H}" fill="${palette.page}"/>`,
		`<rect x="${LEFT}" y="52" width="${RIGHT - LEFT}" height="8" fill="${palette.ink}"/>`,
		`<text x="${LEFT - 4}" y="156" class="display" font-size="104" fill="${palette.ink}">REXBURG POLICE ACTIVITY</text>`,
		`<text x="${LEFT}" y="200" class="mono" font-size="16" fill="${palette.ink}">${fmt(rows.length).toUpperCase()} REPORTS, ONE MARK EACH. ${longDate(firstDate).toUpperCase()} TO ${longDate(lastDate).toUpperCase()}.</text>`,
		...parts,
		`<text x="${LEFT}" y="${H - 34}" class="mono" fill="${palette.secondary}">Unofficial. Built from reports the Rexburg Police Department publishes.</text>`,
		"</svg>",
		"",
	].join("\n");
}

async function rasterize(svg: string, size: { width: number; height: number }, out: string) {
	const { chromium } = await import("playwright");
	const fonts = path.join(import.meta.dirname, "..", "node_modules");
	const face = (family: string, weight: string, file: string) =>
		`@font-face{font-family:'${family}';font-weight:${weight};src:url('${pathToFileURL(path.join(fonts, file)).href}')}`;
	const html = `<!doctype html><style>${[
		face(
			"Big Shoulders Display",
			"700 900",
			"@fontsource-variable/big-shoulders-display/files/big-shoulders-display-latin-wght-normal.woff2",
		),
		face(
			"IBM Plex Mono",
			"400",
			"@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2",
		),
	].join(
		"",
	)}html,body{margin:0}svg{display:block;width:${size.width}px;height:${size.height}px}</style>${svg}`;
	const file = path.join(mkdtempSync(path.join(tmpdir(), "site-images-")), "image.html");
	writeFileSync(file, html);
	const browser = await chromium.launch();
	const page = await browser.newPage({ viewport: size });
	await page.goto(pathToFileURL(file).href);
	await page.waitForFunction("document.fonts.status === 'loaded'");
	await page.screenshot({ path: out });
	await browser.close();
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
	const root = path.join(import.meta.dirname, "..");
	const rows: Row[] = JSON.parse(readFileSync(path.join(root, "data", "dataset.json"), "utf8"));
	const palette = lightPalette(readFileSync(path.join(root, "web/src/styles/tokens.css"), "utf8"));
	const pub = path.join(root, "web", "public");
	const icon = faviconSvg(rows, palette);
	writeFileSync(path.join(pub, "favicon.svg"), icon);
	await rasterize(icon, { width: 32, height: 32 }, path.join(pub, "favicon.png"));
	await rasterize(icon, { width: 180, height: 180 }, path.join(pub, "apple-touch-icon.png"));
	await rasterize(socialSvg(rows, palette), { width: W, height: H }, path.join(pub, "social.png"));
	console.log(
		"Wrote favicon.svg, favicon.png, apple-touch-icon.png and social.png to web/public/.",
	);
}
