import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import { Loaded } from "./App";
import { lazyPage } from "./lib/lazy-page";

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

it("shows a page whose code fails to arrive as one notice, asks once, and tries again on request", async () => {
	vi.spyOn(console, "error").mockImplementation(() => {});
	let asked = 0;
	let fail = true;
	const page = lazyPage(() => {
		asked += 1;
		return fail
			? Promise.reject(new Error("Failed to fetch dynamically imported module"))
			: Promise.resolve(() => <p>About this site</p>);
	});
	render(
		<MemoryRouter initialEntries={["/about"]}>
			<Loaded page={page} />
		</MemoryRouter>,
	);
	expect(await screen.findByText("This page could not be loaded.")).toBeTruthy();
	// Give a looping render every chance to ask again.
	await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
	expect(asked).toBe(1);
	expect(screen.getAllByText("This page could not be loaded.")).toHaveLength(1);

	fail = false;
	fireEvent.click(screen.getByRole("button", { name: "Try again" }));
	expect(await screen.findByText("About this site")).toBeTruthy();
	expect(asked).toBe(2);
});
