// A grid over the marks so the one under the pointer is found by looking in nine cells, however
// many marks there are.
export type PickIndex = {
	cell: number;
	cols: number;
	rows: number;
	// Marks of grid cell g are items[starts[g]] up to items[starts[g + 1]].
	starts: Int32Array;
	items: Int32Array;
	positions: Float32Array;
	sizes: Float32Array;
};

export function buildIndex(positions: Float32Array, sizes: Float32Array, cell: number): PickIndex {
	const count = positions.length / 2;
	let width = 0;
	let height = 0;
	for (let i = 0; i < count; i++) {
		const x = positions[2 * i] as number;
		if (Number.isNaN(x)) continue;
		const s = sizes[i] as number;
		width = Math.max(width, x + s);
		height = Math.max(height, (positions[2 * i + 1] as number) + s);
	}
	const cols = Math.max(1, Math.ceil(width / cell));
	const rows = Math.max(1, Math.ceil(height / cell));
	const of = (i: number) => {
		const x = positions[2 * i] as number;
		if (Number.isNaN(x) || x < 0) return -1;
		const y = positions[2 * i + 1] as number;
		if (y < 0) return -1;
		const size = sizes[i] as number;
		const cx = Math.min(cols - 1, Math.floor((x + size / 2) / cell));
		const cy = Math.min(rows - 1, Math.floor((y + size / 2) / cell));
		return cy * cols + cx;
	};
	const starts = new Int32Array(cols * rows + 1);
	for (let i = 0; i < count; i++) {
		const g = of(i);
		if (g >= 0) starts[g + 1] = (starts[g + 1] ?? 0) + 1;
	}
	for (let g = 0; g < cols * rows; g++) starts[g + 1] = (starts[g + 1] ?? 0) + (starts[g] ?? 0);
	const fill = starts.slice(0, -1);
	const items = new Int32Array(starts[cols * rows] ?? 0);
	for (let i = 0; i < count; i++) {
		const g = of(i);
		if (g < 0) continue;
		items[fill[g] ?? 0] = i;
		fill[g] = (fill[g] ?? 0) + 1;
	}
	return { cell, cols, rows, starts, items, positions, sizes };
}

// The mark nearest the point within `reach` of its edge, or -1. `reach` must not exceed half a cell.
export function pickAt(index: PickIndex, x: number, y: number, reach: number): number {
	const { cell, cols, rows, starts, items, positions, sizes } = index;
	const cx = Math.floor(x / cell);
	const cy = Math.floor(y / cell);
	let best = -1;
	let bestDistance = reach * reach;
	for (let gy = cy - 1; gy <= cy + 1; gy++) {
		if (gy < 0 || gy >= rows) continue;
		for (let gx = cx - 1; gx <= cx + 1; gx++) {
			if (gx < 0 || gx >= cols) continue;
			const g = gy * cols + gx;
			for (let k = starts[g] ?? 0; k < (starts[g + 1] ?? 0); k++) {
				const i = items[k] ?? 0;
				const mx = positions[2 * i] as number;
				const my = positions[2 * i + 1] as number;
				const size = sizes[i] as number;
				const dx = Math.max(mx - x, 0, x - (mx + size));
				const dy = Math.max(my - y, 0, y - (my + size));
				const d = dx * dx + dy * dy;
				if (d < bestDistance || (d === 0 && best === -1)) {
					best = i;
					bestDistance = d;
				}
			}
		}
	}
	return best;
}

const placed = (positions: Float32Array, i: number) => !Number.isNaN(positions[2 * i] as number);

// The next report with a mark, `by` steps along (negative for back); `from` -1 starts at the edge.
export function stepReport(positions: Float32Array, from: number, by: 1 | -1): number {
	const count = positions.length / 2;
	for (let i = from === -1 ? (by > 0 ? 0 : count - 1) : from + by; i >= 0 && i < count; i += by) {
		if (placed(positions, i)) return i;
	}
	return from;
}

// The first report with a mark on the next (or previous) date that has one.
export function stepDay(
	positions: Float32Array,
	dates: readonly string[],
	from: number,
	by: 1 | -1,
): number {
	if (from === -1) return stepReport(positions, -1, 1);
	const here = dates[from];
	let i = from;
	while (i >= 0 && i < dates.length && dates[i] === here) i += by;
	if (by < 0) {
		while (i >= 0 && !placed(positions, i)) i--;
		if (i < 0) return from;
		const day = dates[i];
		let first = i;
		for (let k = i - 1; k >= 0 && dates[k] === day; k--) if (placed(positions, k)) first = k;
		return first;
	}
	for (; i < dates.length; i++) if (placed(positions, i)) return i;
	return from;
}
