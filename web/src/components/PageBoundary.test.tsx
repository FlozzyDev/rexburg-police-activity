import { cleanup, render, screen } from "@testing-library/react";
import { lazy, Suspense } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { PageBoundary } from "./PageBoundary";

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

it("shows a notice when a page's code fails to load, and tries again on another page", async () => {
	vi.spyOn(console, "error").mockImplementation(() => {});
	const Broken = lazy(() =>
		Promise.reject(new Error("Failed to fetch dynamically imported module")),
	);
	const page = (path: string, child: React.ReactNode) => (
		<PageBoundary page={path}>
			<Suspense fallback={null}>{child}</Suspense>
		</PageBoundary>
	);
	const { rerender } = render(page("/about", <Broken />));
	expect(await screen.findByText("This page could not be loaded.")).toBeTruthy();
	expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
	rerender(page("/data", <p>Data</p>));
	expect(screen.getByText("Data")).toBeTruthy();
});
