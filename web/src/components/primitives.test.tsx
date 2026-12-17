import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Band } from "./Band";
import { BigFigure, countAt } from "./BigFigure";
import { Hang } from "./Hang";
import { Headline, lineIndexes } from "./Headline";
import { Notice } from "./Notice";
import { Shell, ShellStrip } from "./Shell";

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

describe("Headline", () => {
	it("keeps the whole headline as its name when it is split into words for the wipe", () => {
		render(
			<Headline level={1} size="title" wipe>
				What the reports are about
			</Headline>,
		);
		const heading = screen.getByRole("heading", { level: 1 });
		expect(heading.textContent).toBe("What the reports are about");
		expect(heading.querySelectorAll("[data-word]")).toHaveLength(5);
	});

	it("puts words on the same line when they start at the same height", () => {
		expect(lineIndexes([0, 0, 0, 58, 58, 116])).toEqual([0, 0, 0, 1, 1, 2]);
		expect(lineIndexes([10, 10.5, 70])).toEqual([0, 0, 1]);
	});
});

describe("BigFigure", () => {
	it("has the final figure in the page from the start", () => {
		render(<BigFigure value={4041} size="mega" label="reports in 2026" />);
		expect(screen.getByText("4,041")).toBeTruthy();
		expect(screen.getByText("reports in 2026")).toBeTruthy();
	});

	it("counts from zero to the value, easing out, and never past it", () => {
		expect(countAt(4041, 0)).toBe("0");
		expect(countAt(4041, 0.5)).toBe("3,536");
		expect(countAt(4041, 1)).toBe("4,041");
		expect(countAt(4041, 1.4)).toBe("4,041");
	});
});

describe("Band", () => {
	it("wears a group's field colour and the text colour decided for it", () => {
		const { container } = render(<Band tone="traffic">Traffic</Band>);
		const band = container.firstElementChild as HTMLElement;
		expect(band.style.getPropertyValue("--band")).toBe("var(--field-traffic)");
		expect(band.style.getPropertyValue("--band-ink")).toBe("var(--on-field-traffic)");
	});

	it("gives labels and notice text the field's text colour on a field, secondary ink elsewhere", () => {
		const parts = () => (
			<>
				<Hang label="30 November 2026">Entry</Hang>
				<BigFigure value={98} size="display" label="reports" />
				<Notice kind="empty" title="Nothing">
					No reports.
				</Notice>
			</>
		);
		const classes = () =>
			["30 November 2026", "reports", "No reports."].map((t) => screen.getByText(t).className);
		render(<Band tone="welfare">{parts()}</Band>);
		expect(classes().every((c) => /onField/.test(c))).toBe(true);
		cleanup();
		render(<Band tone="surface">{parts()}</Band>);
		expect(classes().some((c) => /onField/.test(c))).toBe(false);
	});

	it("keeps the halftone in a part of the band of its own, never behind the text", () => {
		const { container } = render(
			<Band tone="service" halftone>
				<p>Service and assistance</p>
			</Band>,
		);
		const texture = container.querySelector("[data-halftone]");
		expect(texture).toBeTruthy();
		expect(texture?.contains(screen.getByText("Service and assistance"))).toBe(false);
		expect(texture?.parentElement).toBe(container.firstElementChild);
	});

	it("leaves a plain band on the page colour", () => {
		const { container } = render(<Band tone="plain">Plain</Band>);
		expect((container.firstElementChild as HTMLElement).style.getPropertyValue("--band")).toBe("");
	});
});

describe("ShellStrip", () => {
	it("puts its line in the strip under the header, and nothing outside the Shell", async () => {
		vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
		render(
			<MemoryRouter>
				<Routes>
					<Route element={<Shell />}>
						<Route index element={<ShellStrip>This month so far: 142 reports</ShellStrip>} />
					</Route>
				</Routes>
			</MemoryRouter>,
		);
		const line = await screen.findByText("This month so far: 142 reports");
		expect(line.closest("header")).toBeTruthy();
		expect(line.closest("main")).toBeNull();

		cleanup();
		const alone = render(<ShellStrip>Nowhere</ShellStrip>);
		expect(alone.container.textContent).toBe("");
	});
});
