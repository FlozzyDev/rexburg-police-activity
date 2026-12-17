import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from "three";
import type { Palette } from "../ledger/paint";
import { EASE } from "../ledger/tween";

// The side of one repeat of the unpublished years' hatching, in CSS pixels.
export const HATCH = 12;

// Diagonal lines in secondary ink on the page colour, as the flat wall hatches a missing year.
// Given a texture, it is drawn again in place, for a change of theme.
export function hatchTexture(palette: Palette, texture?: CanvasTexture): CanvasTexture {
	const canvas =
		(texture?.image as HTMLCanvasElement | undefined) ?? document.createElement("canvas");
	canvas.width = HATCH;
	canvas.height = HATCH;
	const ctx = canvas.getContext("2d");
	if (ctx) {
		ctx.fillStyle = palette.page;
		ctx.fillRect(0, 0, HATCH, HATCH);
		ctx.strokeStyle = palette.secondary;
		ctx.globalAlpha = 0.5;
		ctx.lineWidth = 1;
		ctx.beginPath();
		for (const o of [-HATCH, 0, HATCH]) {
			ctx.moveTo(o, HATCH);
			ctx.lineTo(o + HATCH, 0);
		}
		ctx.stroke();
	}
	const out = texture ?? new CanvasTexture(canvas);
	out.wrapS = RepeatWrapping;
	out.wrapT = RepeatWrapping;
	out.colorSpace = SRGBColorSpace;
	out.needsUpdate = true;
	return out;
}

// Runs `step` with the eased time from 0 to 1 over `ms`, keeping its frame ids in `frames` so
// they can be cancelled.
export function animate(ms: number, step: (t: number) => void, frames: Set<number>): Promise<void> {
	return new Promise((resolve) => {
		const start = performance.now();
		const tick = (now: number) => {
			const t = Math.min(1, (now - start) / ms);
			step(EASE(t));
			if (t < 1) {
				const id = requestAnimationFrame((n) => {
					frames.delete(id);
					tick(n);
				});
				frames.add(id);
			} else resolve();
		};
		tick(start);
	});
}
