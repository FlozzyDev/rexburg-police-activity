import { act, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from "react-router";
import { vi } from "vitest";
import type { MetaResponse, ReportRow, YearData } from "../../../src/api/types";
import { Explore } from "./Explore";

// The Explore page's test fixtures: a small meta, years of made reports, and a fake API.
export const META: MetaResponse = {
	firstDate: "2024-01-01",
	lastDate: "2026-12-15",
	total: 9032,
	groups: [],
	classifications: [
		{ classification: "THEFT", group: "property", count: 301 },
		{ classification: "TRAFFIC ACCIDENT", group: "traffic", count: 412 },
	],
	months: ["2024-03", "2026-01", "2026-10", "2026-12"].map((month) => ({ month, count: 1 })),
	setAside: 35,
	lastChecked: null,
	lastUpdated: null,
};

let counter = 0;
export function rows(n: number, over: Partial<ReportRow>): ReportRow[] {
	return Array.from({ length: n }, () => {
		counter++;
		return {
			id: `r${String(counter).padStart(4, "0")}`,
			date: "2026-10-26",
			classification: "FOUND PROPERTY",
			group: "property",
			synopsis: `Officers took a report of a found bicycle (${counter}).`,
			...over,
		};
	});
}

export function yearOf(y: string, reports: ReportRow[]): YearData {
	const months = [...new Set(reports.map((r) => r.date.slice(0, 7)))].sort();
	return {
		year: y,
		months: months.map((month) => ({
			month,
			reports: reports.filter((r) => r.date.startsWith(month)),
		})),
	};
}

// 2026: 12 property reports with "bicycle" since 1 January, beside reports that differ in one way each.
export const BICYCLES = rows(12, {});
export const YEARS: Record<string, YearData> = {
	"2024": yearOf("2024", rows(3, { date: "2024-03-02" })),
	"2026": yearOf("2026", [
		...rows(2, { date: "2026-01-05", group: "traffic", classification: "TRAFFIC ACCIDENT" }),
		...rows(3, { date: "2026-01-06", synopsis: "A wallet was found." }),
		...BICYCLES,
		...rows(1, { date: "2026-12-01", group: "welfare", classification: "WELFARE CHECK" }),
	]),
};

type Options = { hold?: string; fail?: string; years?: Record<string, YearData> };

export function serve({ hold, fail, years = YEARS }: Options = {}) {
	let release: () => void = () => {};
	const held = new Promise<void>((resolve) => {
		release = resolve;
	});
	const fetch = vi.fn(async (input: string) => {
		const path = new URL(input, "http://site.test").pathname;
		if (path === "/api/meta") return new Response(JSON.stringify(META));
		const y = path.replace("/api/data/", "");
		if (y === hold) await held;
		if (y === fail)
			return new Response(JSON.stringify({ error: "The database is not answering." }), {
				status: 503,
			});
		const body = years[y];
		return body
			? new Response(JSON.stringify(body))
			: new Response(JSON.stringify({ error: "No reports." }), { status: 404 });
	});
	vi.stubGlobal("fetch", fetch);
	return { fetch, release: () => act(async () => release()) };
}

function Address() {
	const location = useLocation();
	const navigate = useNavigate();
	return (
		<>
			<output data-testid="address">{location.search}</output>
			<button type="button" onClick={() => navigate(-1)}>
				Back
			</button>
			<button type="button" onClick={() => navigate(1)}>
				Forward
			</button>
		</>
	);
}

export function open(address: string) {
	return render(
		<MemoryRouter initialEntries={[address]}>
			<Routes>
				<Route
					path="/explore"
					element={
						<>
							<Explore />
							<Address />
						</>
					}
				/>
			</Routes>
		</MemoryRouter>,
	);
}

export const address = () => screen.getByTestId("address").textContent;
// The answer's sentence comes first; the marks' summary below it starts the same way.
export const answer = async (text: RegExp) => (await screen.findAllByText(text))[0];
export const requested = (fetch: ReturnType<typeof serve>["fetch"]) =>
	fetch.mock.calls.map(([path]) => path);
export const tableRows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
