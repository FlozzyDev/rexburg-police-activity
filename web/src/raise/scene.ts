import {
	AmbientLight,
	BoxGeometry,
	type CanvasTexture,
	Color,
	DirectionalLight,
	Group,
	InstancedMesh,
	type Material,
	Matrix4,
	Mesh,
	MeshLambertMaterial,
	OrthographicCamera,
	Raycaster,
	Scene,
	Vector2,
	Vector3,
	WebGLRenderer,
} from "three";
import type { ReportRow } from "../../../src/api/types";
import type { Placed } from "../ledger/layouts";
import type { Palette } from "../ledger/paint";
import { DURATION } from "../lib/motion";
import { FLAT, mixView, RAISED, type View } from "./orbit";
import { type Box2, frontLabels, pickColumn, uncollided, type Vec3 } from "./overlay";
import { type Interaction, listen } from "./pointer";
import styles from "./scene.module.css";
import { type Column, skyline } from "./skyline";
import { animate, HATCH, hatchTexture } from "./textures";

export type SceneOptions = {
	// The element the WebGL canvas and its labels are put in; it covers the flat wall's stage.
	host: HTMLElement;
	// The flat wall's reports and its placing, which the raised view stands up.
	reports: readonly ReportRow[];
	placed: Placed;
	palette: Palette;
	// Where the flat wall's top left corner sits inside `host`, in CSS pixels.
	origin: { x: number; y: number };
	label: string;
	onHover: (column: Column | null, at: { x: number; y: number } | null) => void;
	onLost: () => void;
};

export type RaisedScene = {
	raise: () => Promise<void>;
	flatten: () => Promise<void>;
	reset: () => void;
	setPalette: (palette: Palette) => void;
	resize: () => void;
	dispose: () => void;
};

const MARKS_MS = 900;
const PLATE = 2;
const DISTANCE = 4000;
// A box is drawn a little thinner than its share of the column, so a column reads as a stack.
const SHEET = 0.84;
const FIT = 0.92;
const LABEL_ORDER: Record<string, number> = { year: 0, absent: 1, month: 2, weekday: 3 };
// Intensities are in three's physical units, where light summing to π gives a surface its own
// colour. Ambient and a sun nearly overhead sum to π on a top face, so a roof is the token's exact
// colour; a side, which the sun barely reaches, is about a fifth darker.
const AMBIENT = 0.8 * Math.PI;
const SUN_FROM = new Vector3(-0.2, 1, 0.3).normalize();
const SUN = (Math.PI - AMBIENT) / SUN_FROM.y;

// The raised wall, drawn only when something changes: no loop runs while it is still.
export function createScene(o: SceneOptions): RaisedScene {
	const { host } = o;
	const sky = skyline(o.reports, o.placed);
	let palette = o.palette;
	const renderer = new WebGLRenderer({ antialias: true, alpha: true });
	renderer.setClearColor(0x000000, 0);
	renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
	const canvas = renderer.domElement;
	canvas.className = styles.canvas ?? "";
	canvas.tabIndex = 0;
	canvas.setAttribute("role", "application");
	canvas.setAttribute("aria-roledescription", "raised ledger of reports");
	canvas.setAttribute(
		"aria-label",
		`${o.label} Arrow keys turn and tip the view, plus and minus zoom.`,
	);
	const layer = document.createElement("div");
	layer.setAttribute("aria-hidden", "true");
	layer.className = styles.labels ?? "";
	host.append(canvas, layer);

	const cx = sky.bounds.x + sky.bounds.width / 2;
	const cz = sky.bounds.y + sky.bounds.height / 2;
	const scene = new Scene();
	const world = new Group();
	world.position.set(-cx, 0, -cz);
	scene.add(world);
	scene.add(new AmbientLight(0xffffff, AMBIENT));
	const sun = new DirectionalLight(0xffffff, SUN);
	sun.position.copy(SUN_FROM);
	scene.add(sun);

	const box = new BoxGeometry(1, 1, 1);
	box.translate(0.5, 0.5, 0.5);
	const columnMaterial = new MeshLambertMaterial({ color: 0xffffff });
	const columns = new InstancedMesh(box, columnMaterial, Math.max(1, sky.column.length));
	columns.count = sky.column.length;
	const sheet = sky.unit >= 3 ? SHEET : 1;
	const m = new Matrix4();
	for (let i = 0; i < sky.column.length; i++) {
		const c = sky.columns[sky.column[i] as number] as Column;
		m.makeScale(c.width, sky.unit * sheet, c.depth);
		m.setPosition(c.x, (sky.level[i] as number) * sky.unit, c.z);
		columns.setMatrixAt(i, m);
	}
	columns.instanceMatrix.needsUpdate = true;
	const stack = new Group();
	stack.position.y = PLATE;
	stack.add(columns);
	world.add(stack);

	const plateMaterial = new MeshLambertMaterial();
	const hatch = hatchTexture(palette);
	const slabTop = new MeshLambertMaterial({ map: hatch });
	const pieces: Mesh[] = [];
	for (const p of sky.plates) {
		const mesh = new Mesh(box, plateMaterial);
		mesh.scale.set(p.width, PLATE, p.height);
		mesh.position.set(p.x, 0, p.y);
		pieces.push(mesh);
	}
	const slabTextures: CanvasTexture[] = [];
	for (const s of sky.slabs) {
		const map = hatch.clone();
		map.repeat.set(s.width / HATCH, s.height / HATCH);
		slabTextures.push(map);
		const top = slabTop.clone();
		top.map = map;
		const mesh = new Mesh(box, [
			plateMaterial,
			plateMaterial,
			top,
			plateMaterial,
			plateMaterial,
			plateMaterial,
		]);
		mesh.scale.set(s.width, PLATE / 2, s.height);
		mesh.position.set(s.x, 0, s.y);
		pieces.push(mesh);
	}
	world.add(...pieces);

	const colour = new Color();
	const paint = () => {
		const marks = palette.marks.map((c) => new Color().setStyle(c));
		for (let i = 0; i < sky.group.length; i++)
			columns.setColorAt(i, marks[sky.group[i] as number] ?? colour.setStyle(palette.ink));
		if (columns.instanceColor) columns.instanceColor.needsUpdate = true;
		plateMaterial.color.setStyle(palette.surface);
		hatchTexture(palette, hatch);
		for (const t of slabTextures) t.needsUpdate = true;
	};
	paint();

	const labels = frontLabels(o.placed.labels, sky.columns, palette.metrics.lineHeight)
		.filter((l) => l.kind in LABEL_ORDER)
		.sort((a, b) => (LABEL_ORDER[a.kind] ?? 9) - (LABEL_ORDER[b.kind] ?? 9));
	const spans = labels.map((l) => {
		const span = document.createElement("span");
		span.textContent = l.text;
		span.dataset.kind = l.kind;
		layer.append(span);
		return span;
	});

	const camera = new OrthographicCamera(-1, 1, 1, -1, 1, 2 * DISTANCE);
	let view: View = FLAT;
	let growth = 0;
	let framing = 0;
	const size = () => ({ width: host.clientWidth || 1, height: host.clientHeight || 1 });
	const corner = new Vector3();
	const point = new Vector3();
	// The way the camera looks.
	const toward = new Vector3();

	// Everything standing, as camera-space pixels from the view's centre at zoom 1: the plates and
	// slabs on the floor and each column's own top.
	const extent = () => {
		let x0 = Number.POSITIVE_INFINITY;
		let x1 = Number.NEGATIVE_INFINITY;
		let y0 = x0;
		let y1 = x1;
		const add = (x: number, y: number, z: number) => {
			corner.set(x - cx, y, z - cz).applyMatrix4(camera.matrixWorldInverse);
			x0 = Math.min(x0, corner.x);
			x1 = Math.max(x1, corner.x);
			y0 = Math.min(y0, -corner.y);
			y1 = Math.max(y1, -corner.y);
		};
		for (const r of [...sky.plates, ...sky.slabs])
			for (const x of [r.x, r.x + r.width])
				for (const z of [r.y, r.y + r.height]) {
					add(x, 0, z);
					add(x, PLATE, z);
				}
		for (const c of sky.columns) {
			const top = PLATE + c.count * sky.unit * growth;
			add(c.x, top, c.z);
			add(c.x + c.width, top, c.z);
			add(c.x, top, c.z + c.depth);
			add(c.x + c.width, top, c.z + c.depth);
		}
		return { width: x1 - x0, height: y1 - y0, mx: (x0 + x1) / 2, my: (y0 + y1) / 2 };
	};

	const place = () => {
		const { width: W, height: H } = size();
		camera.rotation.set(-Math.PI / 2 + view.tilt, view.azimuth, 0, "YXZ");
		camera.position.set(0, 0, 0);
		camera.updateMatrixWorld();
		camera.getWorldDirection(toward);
		camera.position.copy(toward).multiplyScalar(-DISTANCE);
		camera.updateMatrixWorld();
		const e = extent();
		const fit = Math.min((FIT * W) / e.width, (FIT * H) / e.height) * view.zoom;
		const flat = { zoom: 1, x: o.origin.x + cx, y: o.origin.y + cz };
		// Framed, the skyline stands on the foot of its box like the flat marks, not in its middle.
		const foot = (H * (1 + FIT)) / 2;
		const framed = { zoom: fit, x: W / 2 - e.mx * fit, y: foot - (e.my + e.height / 2) * fit };
		const zoom = flat.zoom + (framed.zoom - flat.zoom) * framing;
		const ax = flat.x + (framed.x - flat.x) * framing;
		const ay = flat.y + (framed.y - flat.y) * framing;
		camera.left = -ax / zoom;
		camera.right = (W - ax) / zoom;
		camera.top = ay / zoom;
		camera.bottom = -(H - ay) / zoom;
		camera.updateProjectionMatrix();
		stack.scale.y = Math.max(growth, 0.05 / sky.unit);
		return { W, H };
	};

	const placeLabels = (W: number, H: number) => {
		const { lineHeight: L, charWidth } = palette.metrics;
		const boxes: Box2[] = labels.map((l) => {
			point.set(l.x - cx, PLATE, l.y - cz).project(camera);
			const x = ((point.x + 1) / 2) * W;
			const y = ((1 - point.y) / 2) * H;
			const w = l.text.length * charWidth;
			const left = l.align === "start" ? x : l.align === "middle" ? x - w / 2 : x - w;
			return { x: left, y: y - L / 2, width: w, height: L };
		});
		// A label whose place on the floor a column stands in front of is hidden.
		const back: Vec3 = { x: -toward.x, y: -toward.y / stack.scale.y, z: -toward.z };
		const behind = labels.map(
			(l) =>
				growth > 0 && pickColumn({ x: l.x, y: 0.01, z: l.y }, back, sky.columns, sky.unit) >= 0,
		);
		const show = uncollided(boxes, { width: W, height: H }).map((v, i) => v && !behind[i]);
		spans.forEach((span, i) => {
			const b = boxes[i] as Box2;
			span.style.transform = `translate(${b.x}px, ${b.y}px)`;
			span.style.visibility = show[i] ? "visible" : "hidden";
		});
	};

	let drawn = { W: 0, H: 0 };
	const render = () => {
		const { W, H } = place();
		if (W !== drawn.W || H !== drawn.H) {
			renderer.setSize(W, H);
			drawn = { W, H };
		}
		renderer.render(scene, camera);
		placeLabels(W, H);
	};

	const frames = new Set<number>();
	let pending = 0;
	const requestRender = () => {
		if (pending) return;
		pending = requestAnimationFrame(() => {
			pending = 0;
			render();
		});
	};

	let state: "flat" | "moving" | "raised" = "flat";
	const ray = new Raycaster();
	const ndc = new Vector2();
	const hover = (x: number, y: number) => {
		const { width: W, height: H } = size();
		ndc.set((x / W) * 2 - 1, 1 - (y / H) * 2);
		ray.setFromCamera(ndc, camera);
		const origin = ray.ray.origin;
		const k = pickColumn(
			{ x: origin.x + cx, y: (origin.y - PLATE) / stack.scale.y, z: origin.z + cz },
			{ x: ray.ray.direction.x, y: ray.ray.direction.y / stack.scale.y, z: ray.ray.direction.z },
			sky.columns,
			sky.unit,
		);
		o.onHover(sky.columns[k] ?? null, k >= 0 ? { x, y } : null);
	};
	const interaction: Interaction = {
		active: () => state === "raised",
		view: () => view,
		setView: (v) => {
			view = v;
			requestRender();
		},
		hover,
		leave: () => o.onHover(null, null),
	};
	const unlisten = listen(canvas, interaction);
	const lost = (event: Event) => {
		event.preventDefault();
		o.onLost();
	};
	canvas.addEventListener("webglcontextlost", lost);

	const stop = () => {
		for (const id of frames) cancelAnimationFrame(id);
		frames.clear();
	};

	const move = (from: View, to: View, up: boolean) => {
		stop();
		state = "moving";
		return animate(
			MARKS_MS,
			(t) => {
				const s = up ? t : 1 - t;
				view = mixView(from, to, t);
				growth = s;
				framing = s;
				render();
			},
			frames,
		).then(() => {
			state = up ? "raised" : "flat";
		});
	};

	render();
	return {
		raise: () => move(FLAT, RAISED, true),
		flatten: () => {
			o.onHover(null, null);
			return move(view, FLAT, false);
		},
		reset: () => {
			if (state !== "raised") return;
			const from = view;
			state = "moving";
			animate(
				DURATION.filter,
				(t) => {
					view = mixView(from, RAISED, t);
					render();
				},
				frames,
			).then(() => {
				state = "raised";
			});
		},
		setPalette: (p) => {
			palette = p;
			paint();
			requestRender();
		},
		resize: requestRender,
		dispose: () => {
			stop();
			if (pending) cancelAnimationFrame(pending);
			unlisten();
			canvas.removeEventListener("webglcontextlost", lost);
			columns.dispose();
			box.dispose();
			const materials: Material[] = [columnMaterial, plateMaterial, slabTop];
			for (const piece of pieces)
				if (Array.isArray(piece.material)) materials.push(...piece.material);
			for (const material of new Set(materials)) material.dispose();
			hatch.dispose();
			for (const t of slabTextures) t.dispose();
			renderer.dispose();
			renderer.forceContextLoss();
			canvas.remove();
			layer.remove();
		},
	};
}
