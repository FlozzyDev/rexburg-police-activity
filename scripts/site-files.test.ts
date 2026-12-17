import { describe, expect, it } from "vitest";
import { robots, sitemap } from "./site-files";

describe("sitemap", () => {
	it("lists the fixed routes, then each month page, at the site's origin", () => {
		const xml = sitemap("https://example.org", ["2024-01", "2026-12"]);
		const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
		expect(locs).toEqual([
			"https://example.org/",
			"https://example.org/explore",
			"https://example.org/guide",
			"https://example.org/months",
			"https://example.org/data",
			"https://example.org/about",
			"https://example.org/months/2024-01",
			"https://example.org/months/2026-12",
		]);
		expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
	});
});

describe("robots", () => {
	it("allows every path and names the sitemap", () => {
		expect(robots("https://example.org")).toBe(
			"User-agent: *\nAllow: /\n\nSitemap: https://example.org/sitemap.xml\n",
		);
	});
});
