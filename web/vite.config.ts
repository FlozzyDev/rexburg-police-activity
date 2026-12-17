import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { DEFAULT_ORIGIN, datasetMonths, robots, sitemap } from "../scripts/site-files";

const web = import.meta.dirname;
const origin = (process.env.SITE_URL ?? DEFAULT_ORIGIN).replace(/\/$/, "");

// The sitemap and robots.txt are written with the build, from the months the data holds; the
// page's sharing tags are given the site's own address, and its fonts are preloaded, so text is
// set in its own face from the first paint and nothing moves when the face arrives.
function siteFiles(): Plugin {
	return {
		name: "site-files",
		transformIndexHtml(html, ctx) {
			const fonts = Object.keys(ctx.bundle ?? {}).filter((file) => file.endsWith(".woff2"));
			return {
				html: html.replaceAll("%SITE_URL%", origin),
				tags: fonts.map((file) => ({
					tag: "link",
					attrs: {
						rel: "preload",
						href: `/${file}`,
						as: "font",
						type: "font/woff2",
						crossorigin: "",
					},
					injectTo: "head",
				})),
			};
		},
		generateBundle() {
			const months = datasetMonths(path.join(web, ".."));
			this.emitFile({ type: "asset", fileName: "sitemap.xml", source: sitemap(origin, months) });
			this.emitFile({ type: "asset", fileName: "robots.txt", source: robots(origin) });
		},
	};
}

export default defineConfig({
	root: web,
	plugins: [react(), siteFiles()],
	build: {
		outDir: path.join(web, "..", "dist"),
		emptyOutDir: true,
	},
	server: {
		proxy: { "/api": "http://127.0.0.1:8787" },
	},
});
