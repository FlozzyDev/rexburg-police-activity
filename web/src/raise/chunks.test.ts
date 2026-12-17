import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";
import { FIRST_LOAD_LIMIT, firstLoad, readDist, total } from "../../../scripts/first-load";

const dist = path.join(import.meta.dirname, "..", "..", "..", "dist");

// Three.js names its renderer in the messages it logs, which minifying keeps.
const THREE = "THREE.WebGLRenderer";

it("keeps Three.js in a chunk of its own that the home page does not load", () => {
	expect(existsSync(path.join(dist, "index.html")), "build the site first: pnpm build:web").toBe(
		true,
	);
	const assets = path.join(dist, "assets");
	const withThree = readdirSync(assets)
		.filter((f) => f.endsWith(".js"))
		.filter((f) => readFileSync(path.join(assets, f), "utf8").includes(THREE))
		.map((f) => `assets/${f}`);
	expect(withThree).toHaveLength(1);
	expect(withThree[0]).toMatch(/^assets\/scene-/);
	const home = firstLoad(readDist(dist), "Overview");
	expect(home.map((a) => a.file)).not.toContain(withThree[0]);
	expect(total(home)).toBeLessThanOrEqual(FIRST_LOAD_LIMIT);
});
