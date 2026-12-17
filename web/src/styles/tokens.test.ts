import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { GROUPS } from "../lib/groups";
import { DURATION, EASE_ENTER } from "../lib/motion";

const tokens = readFileSync(path.join(import.meta.dirname, "tokens.css"), "utf8");

// The value a token holds in each theme, following var() through other tokens.
function themed(name: string): { light: string; dark: string } {
	const match = tokens.match(new RegExp(`${name}:\\s*([^;]+);`));
	if (!match?.[1]) throw new Error(`No token ${name}`);
	const value = match[1].trim();
	const alias = value.match(/^var\((--[a-z0-9-]+)\)$/);
	if (alias?.[1]) return themed(alias[1]);
	const pair = value.match(/^light-dark\((#[0-9a-f]{6}),\s*(#[0-9a-f]{6})\)$/i);
	if (!pair?.[1] || !pair[2]) throw new Error(`${name} is not a light-dark() pair: ${value}`);
	return { light: pair[1], dark: pair[2] };
}

function luminance(hex: string): number {
	const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
		const v = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
		return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
	return (hi + 0.05) / (lo + 0.05);
}

function plain(name: string): string {
	const match = tokens.match(new RegExp(`${name}:\\s*([^;]+);`));
	if (!match?.[1]) throw new Error(`No token ${name}`);
	return match[1].trim();
}

describe("motion", () => {
	it("gives the Web Animations API the same timings as the tokens", () => {
		const named: Record<keyof typeof DURATION, string> = {
			filter: "--duration-filter",
			rule: "--duration-rule",
			bar: "--duration-bar",
			count: "--duration-count",
			line: "--duration-line",
			stagger: "--stagger-bar",
			staggerLine: "--stagger-line",
			staggerUnit: "--stagger-unit",
		};
		for (const [key, token] of Object.entries(named)) {
			expect(plain(token), token).toBe(`${DURATION[key as keyof typeof DURATION]}ms`);
		}
		expect(plain("--ease-enter")).toBe(EASE_ENTER);
	});
});

describe("group fields", () => {
	it.each(GROUPS.map((g) => g.id))("text on the %s field reaches 5:1 in both themes", (id) => {
		const field = themed(`--field-${id}`);
		const text = themed(`--on-field-${id}`);
		expect(contrast(field.light, text.light)).toBeGreaterThanOrEqual(5);
		expect(contrast(field.dark, text.dark)).toBeGreaterThanOrEqual(5);
	});

	it("measures contrast the WCAG way", () => {
		expect(contrast("#000000", "#ffffff")).toBeCloseTo(21);
		expect(contrast("#14110f", "#2e85e9")).toBeCloseTo(5.06, 2);
	});
});
