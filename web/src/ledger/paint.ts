import type { ReportRow } from "../../../src/api/types";
import { GROUPS } from "../lib/groups";
import type { Box, Label, Metrics, Rect } from "./layouts";
import type { Frame } from "./tween";

export type Highlight = ((report: ReportRow) => boolean) | ReadonlySet<string>;

export type Palette = {
	marks: string[];
	ink: string;
	secondary: string;
	page: string;
	surface: string;
	font: string;
	metrics: Metrics;
};

export const DPR_CAP = 2;
const DIM = 0.35;
const LEVELS = 10;

// Custom properties are not resolved by getComputedStyle, so each is set on a hidden element and
// read back as the colour or font it becomes.
export function readPalette(probe: HTMLElement): Palette {
	const read = (token: string) => {
		probe.style.color = `var(${token})`;
		return getComputedStyle(probe).color;
	};
	const ink = read("--color-ink");
	// Group colours in their order, then ink for marks drawn without their group.
	const marks = [...GROUPS.map((g) => read(`--data-${g.id}`)), ink];
	const secondary = read("--color-ink-secondary");
	const page = read("--color-page");
	const surface = read("--color-surface");
	const style = getComputedStyle(probe);
	const size = Number.parseFloat(style.fontSize) || 12;
	const font = `${size}px ${style.fontFamily || "monospace"}`;
	const measured = document.createElement("canvas").getContext("2d");
	let charWidth = size * 0.6;
	if (measured) {
		measured.font = font;
		charWidth = measured.measureText("0000000000").width / 10 || charWidth;
	}
	return {
		marks,
		ink,
		secondary,
		page,
		surface,
		font,
		metrics: { lineHeight: Math.round(size * 1.5), charWidth },
	};
}

export function highlighted(
	reports: readonly ReportRow[],
	highlight: Highlight | undefined,
): Uint8Array | null {
	if (!highlight) return null;
	const test = typeof highlight === "function" ? highlight : (r: ReportRow) => highlight.has(r.id);
	return Uint8Array.from(reports, (r) => (test(r) ? 1 : 0));
}

// What is drawn besides the marks, and how far it has faded in.
export type Furniture = { labels: Label[]; bands: Rect[]; alpha: number };
export type Scene = { frame: Frame; now: Furniture; old: Furniture | null };

const HATCH_STEP = 6;

// Reused from frame to frame so drawing allocates nothing.
let keys = new Int32Array(0);
let order = new Int32Array(0);
let starts = new Int32Array(0);
// Secondary ink, not the rule colour: the dark theme's rule is too close to the page to read.
const HATCH_ALPHA = 0.5;

function hatch(ctx: CanvasRenderingContext2D, band: Rect) {
	ctx.save();
	ctx.beginPath();
	ctx.rect(band.x, band.y, band.width, band.height);
	ctx.clip();
	ctx.beginPath();
	for (let x = band.x - band.height; x < band.x + band.width; x += HATCH_STEP) {
		ctx.moveTo(x, band.y + band.height);
		ctx.lineTo(x + band.height, band.y);
	}
	ctx.stroke();
	ctx.restore();
}

export function paint(
	canvas: HTMLCanvasElement,
	box: Box,
	scene: Scene,
	palette: Palette,
	colours: Uint8Array,
	lit: Uint8Array | null,
	ring: number,
) {
	const ctx = canvas.getContext("2d");
	if (!ctx) return;
	const dpr = Math.min(DPR_CAP, window.devicePixelRatio || 1);
	ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
	ctx.clearRect(0, 0, box.width, box.height);
	ctx.font = palette.font;
	ctx.textBaseline = "middle";
	const furniture = (f: Furniture | null) => {
		if (!f || f.alpha <= 0) return;
		ctx.globalAlpha = f.alpha * HATCH_ALPHA;
		ctx.strokeStyle = palette.secondary;
		ctx.lineWidth = 1;
		for (const band of f.bands) hatch(ctx, band);
		ctx.globalAlpha = f.alpha;
		for (const l of f.labels) {
			ctx.textAlign = l.align === "middle" ? "center" : l.align === "end" ? "right" : "left";
			if (l.kind === "absent") {
				const w = ctx.measureText(l.text).width;
				const h = palette.metrics.lineHeight;
				ctx.fillStyle = palette.page;
				ctx.fillRect(l.x - h / 4, l.y - h / 2, w + h / 2, h);
			}
			ctx.fillStyle =
				l.kind === "year" || l.kind === "period" || l.kind === "absent"
					? palette.ink
					: palette.secondary;
			ctx.fillText(l.text, l.x, l.y);
		}
	};
	furniture(scene.old);
	furniture(scene.now);

	const { positions, sizes, alpha } = scene.frame;
	const count = alpha.length;
	const levels = LEVELS + 1;
	const buckets = palette.marks.length * levels;
	if (keys.length < count) {
		keys = new Int32Array(count);
		order = new Int32Array(count);
	}
	if (starts.length < buckets + 1) starts = new Int32Array(buckets + 1);
	starts.fill(0, 0, buckets + 1);
	// Marks are drawn one path per colour and opacity, found by a counting sort on that pair.
	for (let i = 0; i < count; i++) {
		const a = (alpha[i] ?? 0) * (lit && lit[i] === 0 ? DIM : 1);
		const key = a <= 0.02 ? -1 : (colours[i] ?? 0) * levels + Math.round(a * LEVELS);
		keys[i] = key;
		if (key >= 0) starts[key + 1] = (starts[key + 1] ?? 0) + 1;
	}
	for (let b = 0; b < buckets; b++) starts[b + 1] = (starts[b + 1] ?? 0) + (starts[b] ?? 0);
	for (let i = 0; i < count; i++) {
		const key = keys[i] ?? -1;
		if (key < 0) continue;
		const at = starts[key] ?? 0;
		order[at] = i;
		starts[key] = at + 1;
	}
	// Whole device pixels, so a mark is never smeared across two, and never under one.
	ctx.setTransform(1, 0, 0, 1, 0, 0);
	let from = 0;
	for (let b = 0; b < buckets; b++) {
		const to = starts[b] ?? 0;
		if (to === from) continue;
		ctx.globalAlpha = (b % levels) / LEVELS;
		ctx.fillStyle = palette.marks[Math.floor(b / levels)] ?? palette.ink;
		ctx.beginPath();
		for (let k = from; k < to; k++) {
			const i = order[k] ?? 0;
			const side = Math.max(1, Math.round((sizes[i] as number) * dpr));
			ctx.rect(
				Math.round((positions[2 * i] as number) * dpr),
				Math.round((positions[2 * i + 1] as number) * dpr),
				side,
				side,
			);
		}
		ctx.fill();
		from = to;
	}
	ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
	ctx.globalAlpha = 1;
	if (ring >= 0) {
		const x = positions[2 * ring] as number;
		const y = positions[2 * ring + 1] as number;
		const s = sizes[ring] as number;
		if (!Number.isNaN(x)) {
			ctx.strokeStyle = palette.ink;
			ctx.lineWidth = 1.5;
			ctx.strokeRect(x - 2, y - 2, s + 4, s + 4);
		}
	}
}
