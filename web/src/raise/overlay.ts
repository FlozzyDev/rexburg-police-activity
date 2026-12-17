import type { Label } from "../ledger/layouts";
import type { Column } from "./skyline";

export type Box2 = { x: number; y: number; width: number; height: number };
export type Vec3 = { x: number; y: number; z: number };

// Which labels to show, in the order given (the first wins): a label is hidden when it would run
// into one already shown or past the edge of the view.
export function uncollided(
	boxes: readonly Box2[],
	view: { width: number; height: number },
): boolean[] {
	const shown: Box2[] = [];
	return boxes.map((b) => {
		if (b.x < 0 || b.y < 0 || b.x + b.width > view.width || b.y + b.height > view.height)
			return false;
		const hit = shown.some(
			(s) =>
				b.x < s.x + s.width && s.x < b.x + b.width && b.y < s.y + s.height && s.y < b.y + b.height,
		);
		if (!hit) shown.push(b);
		return !hit;
	});
}

// The nearest column a ray passes through, in the wall's own coordinates: x and z as on the flat
// wall, y up from the floor the columns stand on, each box `unit` high. -1 for none.
export function pickColumn(
	origin: Vec3,
	direction: Vec3,
	columns: readonly Column[],
	unit: number,
): number {
	let best = -1;
	let nearest = Number.POSITIVE_INFINITY;
	const inv = { x: 1 / direction.x, y: 1 / direction.y, z: 1 / direction.z };
	const slab = (o: number, i: number, lo: number, hi: number): [number, number] => {
		const a = (lo - o) * i;
		const b = (hi - o) * i;
		return a < b ? [a, b] : [b, a];
	};
	columns.forEach((c, k) => {
		const [x0, x1] = slab(origin.x, inv.x, c.x, c.x + c.width);
		const [y0, y1] = slab(origin.y, inv.y, 0, c.count * unit);
		const [z0, z1] = slab(origin.z, inv.z, c.z, c.z + c.depth);
		const enter = Math.max(x0, y0, z0);
		const leave = Math.min(x1, y1, z1);
		if (enter <= leave && leave >= 0 && enter < nearest) {
			nearest = enter;
			best = k;
		}
	});
	return best;
}

// On the flat wall a row's month names sit above its cells; raised, that is behind its columns,
// so they move to the row's front edge, a line below its last cells, where nothing stands.
export function frontLabels(
	labels: readonly Label[],
	columns: readonly Column[],
	line: number,
): Label[] {
	const rows = [...new Set(labels.filter((l) => l.kind === "month").map((l) => l.y))].sort(
		(a, b) => a - b,
	);
	const front = new Map<number, number>();
	rows.forEach((y, k) => {
		const next = rows[k + 1] ?? Number.POSITIVE_INFINITY;
		let edge = y;
		for (const c of columns) if (c.z > y && c.z < next) edge = Math.max(edge, c.z + c.depth);
		front.set(y, edge + line / 2);
	});
	return labels.map((l) => (l.kind === "month" ? { ...l, y: front.get(l.y) ?? l.y } : l));
}
