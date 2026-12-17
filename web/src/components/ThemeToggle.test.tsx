import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { THEME_KEY } from "../lib/theme";
import { ThemeToggle } from "./ThemeToggle";

const html = document.documentElement;

beforeEach(() => {
	localStorage.clear();
	delete html.dataset.theme;
});

afterEach(cleanup);

describe("ThemeToggle", () => {
	it("starts light without a stored choice and sets data-theme when pressed", () => {
		render(<ThemeToggle />);
		const button = screen.getByRole("button", { name: "Dark theme" });
		expect(button.getAttribute("aria-pressed")).toBe("false");

		fireEvent.click(button);
		expect(html.dataset.theme).toBe("dark");
		expect(button.getAttribute("aria-pressed")).toBe("true");

		fireEvent.click(button);
		expect(html.dataset.theme).toBe("light");
		expect(button.getAttribute("aria-pressed")).toBe("false");
	});

	it("remembers the choice for the next visit", () => {
		const first = render(<ThemeToggle />);
		fireEvent.click(screen.getByRole("button", { name: "Dark theme" }));
		expect(localStorage.getItem(THEME_KEY)).toBe("dark");
		first.unmount();

		delete html.dataset.theme;
		render(<ThemeToggle />);
		expect(screen.getByRole("button", { name: "Dark theme" }).getAttribute("aria-pressed")).toBe(
			"true",
		);
	});
});
