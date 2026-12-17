// Where the camera looks from: turned about the upright by `azimuth`, tipped from straight down
// by `tilt` (radians), and `zoom` times the size that frames the whole wall.
export type View = { azimuth: number; tilt: number; zoom: number };

const DEG = Math.PI / 180;
// Never under the floor, never turned so far that the wall is seen edge on or lost.
export const LIMITS = {
	tilt: [0, 72 * DEG],
	azimuth: [-80 * DEG, 80 * DEG],
	zoom: [0.7, 3],
} as const;

export const FLAT: View = { azimuth: 0, tilt: 0, zoom: 1 };
export const RAISED: View = { azimuth: -8 * DEG, tilt: 45 * DEG, zoom: 1 };

// Radians turned for each pixel dragged, and for each arrow key press.
const DRAG = 0.006;
const KEY_TURN = 6 * DEG;
const KEY_ZOOM = 1.15;

const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, v));

export function clampView(v: View): View {
	return {
		azimuth: clamp(v.azimuth, LIMITS.azimuth),
		tilt: clamp(v.tilt, LIMITS.tilt),
		zoom: clamp(v.zoom, LIMITS.zoom),
	};
}

// Dragging right turns the wall to the right; dragging down tips it toward the floor plan.
export function dragView(v: View, dx: number, dy: number): View {
	return clampView({ ...v, azimuth: v.azimuth - dx * DRAG, tilt: v.tilt - dy * DRAG });
}

export function pinchView(v: View, scale: number): View {
	return clampView({ ...v, zoom: v.zoom * scale });
}

// Arrow keys turn and tip, + and - zoom; null for a key that does not move the view.
export function keyView(v: View, key: string): View | null {
	switch (key) {
		case "ArrowLeft":
			return clampView({ ...v, azimuth: v.azimuth + KEY_TURN });
		case "ArrowRight":
			return clampView({ ...v, azimuth: v.azimuth - KEY_TURN });
		case "ArrowUp":
			return clampView({ ...v, tilt: v.tilt + KEY_TURN });
		case "ArrowDown":
			return clampView({ ...v, tilt: v.tilt - KEY_TURN });
		case "+":
		case "=":
			return pinchView(v, KEY_ZOOM);
		case "-":
			return pinchView(v, 1 / KEY_ZOOM);
		default:
			return null;
	}
}

export function mixView(a: View, b: View, t: number): View {
	return {
		azimuth: a.azimuth + (b.azimuth - a.azimuth) * t,
		tilt: a.tilt + (b.tilt - a.tilt) * t,
		zoom: a.zoom + (b.zoom - a.zoom) * t,
	};
}
