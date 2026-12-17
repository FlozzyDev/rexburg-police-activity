import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Page } from "./Page";

afterEach(cleanup);

describe("Page", () => {
	it("names the page and the site in the document title, with one h1", async () => {
		render(<Page title="Explore the reports" lead="Search and filter." />);
		await screen.findByRole("heading", { level: 1, name: "Explore the reports" });
		expect(document.title).toBe("Explore the reports – Rexburg Police Activity");
		expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
	});

	it("does not repeat the site's name when the page is named after it", () => {
		render(<Page title="Rexburg Police Activity" />);
		expect(document.title).toBe("Rexburg Police Activity");
	});
});
