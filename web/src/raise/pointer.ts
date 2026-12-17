import { dragView, keyView, pinchView, type View } from "./orbit";

export type Interaction = {
	active: () => boolean;
	view: () => View;
	setView: (view: View) => void;
	hover: (x: number, y: number) => void;
	leave: () => void;
};

// Past this many pixels a press is a drag, not a tap.
const TAP = 4;

// Drag to orbit, two fingers to zoom, arrow keys and + and - from the keyboard. Returns the
// function that stops listening.
export function listen(el: HTMLElement, it: Interaction): () => void {
	const down = new Map<number, { x: number; y: number }>();
	let travelled = 0;
	let spread = 0;
	const local = (e: PointerEvent) => {
		const r = el.getBoundingClientRect();
		return { x: e.clientX - r.left, y: e.clientY - r.top };
	};
	const distance = () => {
		const [a, b] = [...down.values()];
		return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
	};

	const onDown = (e: PointerEvent) => {
		if (!it.active()) return;
		el.setPointerCapture?.(e.pointerId);
		down.set(e.pointerId, local(e));
		travelled = 0;
		spread = distance();
		const p = local(e);
		it.hover(p.x, p.y);
	};
	const onMove = (e: PointerEvent) => {
		if (!it.active()) return;
		const p = local(e);
		const last = down.get(e.pointerId);
		if (!last) {
			it.hover(p.x, p.y);
			return;
		}
		down.set(e.pointerId, p);
		if (down.size >= 2) {
			const now = distance();
			if (spread > 0 && now > 0) it.setView(pinchView(it.view(), now / spread));
			spread = now;
			return;
		}
		const dx = p.x - last.x;
		const dy = p.y - last.y;
		travelled += Math.abs(dx) + Math.abs(dy);
		if (travelled > TAP) {
			it.leave();
			it.setView(dragView(it.view(), dx, dy));
		}
	};
	const onUp = (e: PointerEvent) => {
		down.delete(e.pointerId);
		spread = distance();
	};
	const onKey = (e: KeyboardEvent) => {
		if (!it.active()) return;
		const next = keyView(it.view(), e.key);
		if (!next) return;
		e.preventDefault();
		it.leave();
		it.setView(next);
	};
	const onLeave = () => {
		if (down.size === 0) it.leave();
	};

	el.addEventListener("pointerdown", onDown);
	el.addEventListener("pointermove", onMove);
	el.addEventListener("pointerup", onUp);
	el.addEventListener("pointercancel", onUp);
	el.addEventListener("pointerleave", onLeave);
	el.addEventListener("keydown", onKey);
	return () => {
		el.removeEventListener("pointerdown", onDown);
		el.removeEventListener("pointermove", onMove);
		el.removeEventListener("pointerup", onUp);
		el.removeEventListener("pointercancel", onUp);
		el.removeEventListener("pointerleave", onLeave);
		el.removeEventListener("keydown", onKey);
	};
}
