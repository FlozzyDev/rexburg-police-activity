import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MetaResponse, ReportRow, YearData } from "../../../src/api/types";
import { forgetYears } from "../lib/dataset";
import { guideGroups } from "../lib/guide";
import { Guide } from "./Guide";

afterEach(() => {
	cleanup();
	forgetYears();
	vi.unstubAllGlobals();
});

const META: MetaResponse = {
	firstDate: "2026-01-01",
	lastDate: "2026-12-15",
	total: 0,
	groups: [],
	classifications: [
		{ classification: "SECURITY CHECK", group: "welfare", count: 24 },
		{ classification: "MEDICAL", group: "welfare", count: 30 },
		{ classification: "PROPERTY", group: "service", count: 12 },
		{ classification: "HOMICIDE", group: "people", count: 1 },
	],
	months: Array.from({ length: 12 }, (_, i) => ({
		month: `2026-${String(i + 1).padStart(2, "0")}`,
		count: 0,
	})),
	setAside: 0,
	lastChecked: null,
	lastUpdated: null,
};

function row(date: string, classification: string, group: string): ReportRow {
	return { id: `${date}-${classification}`, date, classification, group, synopsis: "" };
}

// SECURITY CHECK: twenty in March, four in October, none on a Sunday.
const reports: ReportRow[] = [
	...Array.from({ length: 20 }, (_, i) =>
		row(`2026-03-${String(2 + (i % 5)).padStart(2, "0")}`, "SECURITY CHECK", "welfare"),
	),
	...Array.from({ length: 3 }, () => row("2026-10-06", "SECURITY CHECK", "welfare")),
	row("2026-10-10", "SECURITY CHECK", "welfare"),
];
const YEAR: YearData = { year: "2026", months: [{ month: "2026-03", reports }] };

function serve() {
	vi.stubGlobal(
		"fetch",
		vi.fn(async (path: string) => {
			const body = path === "/api/meta" ? META : path === "/api/data/2026" ? YEAR : undefined;
			return new Response(JSON.stringify(body ?? {}), { status: body ? 200 : 404 });
		}),
	);
}

const show = () =>
	render(
		<MemoryRouter initialEntries={["/guide"]}>
			<Guide />
		</MemoryRouter>,
	);

describe("guideGroups", () => {
	it("keeps the seven groups in order, each most frequent first, filtered by name", () => {
		const groups = guideGroups(META.classifications, "");
		expect(groups.map((g) => g.group.id)).toEqual([
			"service",
			"traffic",
			"property",
			"disturbances",
			"welfare",
			"people",
			"other",
		]);
		const welfare = groups.find((g) => g.group.id === "welfare");
		expect(welfare?.classifications.map((c) => c.classification)).toEqual([
			"MEDICAL",
			"SECURITY CHECK",
		]);
		expect(welfare?.total).toBe(54);
		const found = guideGroups(META.classifications, " security ");
		expect(found.flatMap((g) => g.classifications.map((c) => c.classification))).toEqual([
			"SECURITY CHECK",
		]);
		expect(found.find((g) => g.group.id === "welfare")?.total).toBe(54);
	});
});

describe("Field guide", () => {
	it("shows each classification under its group with its summary, seal and anchor", async () => {
		serve();
		show();
		const entry = await screen.findByRole("article", { name: "SECURITY CHECK" });
		expect(entry.id).toBe("security-check");
		expect(within(entry).getByText(/^Usually a welfare check on a person/)).toBeTruthy();
		expect(within(entry).getByText("24 reports")).toBeTruthy();
		expect(
			within(entry)
				.getByRole("link", { name: "Read the 24 reports in Explore" })
				.getAttribute("href"),
		).toBe("/explore?classification=SECURITY+CHECK");
		expect(
			await within(entry).findByRole("img", {
				name: "Most common in March and October; fewest on Sundays.",
			}),
		).toBeTruthy();

		const welfare = screen.getByRole("region", { name: "Welfare and health" });
		expect(welfare.id).toBe("group-welfare");
		expect(
			within(welfare)
				.getAllByRole("article")
				.map((a) => a.getAttribute("aria-label")),
		).toEqual(["MEDICAL", "SECURITY CHECK"]);

		const rare = screen.getByRole("article", { name: "HOMICIDE" });
		expect(within(rare).getByText("too few to draw").getAttribute("aria-hidden")).toBe("true");
		expect(
			within(rare)
				.getAllByRole("img")
				.map((i) => i.getAttribute("aria-label")),
		).toEqual(["Too few reports to draw a seal."]);
		expect(within(rare).getByText("Too few reports to describe.")).toBeTruthy();
		expect(screen.getByText(/not official or legal definitions/)).toBeTruthy();
	});

	it("shows a classification the department has added under Other with no summary yet", async () => {
		const added = { classification: "PARKING COMPLAINT", group: "other", count: 2 };
		const once = { classification: "AGENCY ASSIST A K9", group: "other", count: 1 };
		const file = {
			label: "2026 March Daily Activity Report",
			url: "https://example.test/march.pdf",
			from: "2026-03-01",
			to: "2026-03-31",
			firstDate: "2026-03-01",
			lastDate: "2026-03-31",
			newClassifications: [
				{ name: "PARKING COMPLAINT", rows: 4, uncertain: false },
				{ name: "AGENCY ASSIST A K9", rows: 1, uncertain: true },
			],
			possibleClassifications: [],
			markedDuplicates: 0,
			statedTotal: 300,
			status: "ok",
			lastRead: null,
		};
		const status = { lastCheck: null, lastIngest: null, files: [file] };
		vi.stubGlobal(
			"fetch",
			vi.fn(async (path: string) => {
				const body =
					path === "/api/meta"
						? { ...META, classifications: [...META.classifications, added, once] }
						: path === "/api/data/2026"
							? YEAR
							: path === "/api/status"
								? status
								: undefined;
				return new Response(JSON.stringify(body ?? {}), { status: body ? 200 : 404 });
			}),
		);
		show();
		const entry = await screen.findByRole("article", { name: "PARKING COMPLAINT" });
		expect(entry.closest("section")?.id).toBe("group-other");
		expect(within(entry).getByText("No summary yet.")).toBeTruthy();
		const unsure = await screen.findByRole("article", { name: "AGENCY ASSIST A K9" });
		expect(
			await within(unsure).findByText("Seen once in a new report; the name may be incomplete."),
		).toBeTruthy();
	});

	it("narrows by name as the visitor types", async () => {
		serve();
		show();
		const box = await screen.findByLabelText("Find a classification");
		fireEvent.change(box, { target: { value: "prop" } });
		const entries = screen.getAllByRole("article").filter((a) => a.hasAttribute("aria-label"));
		expect(entries.map((a) => a.getAttribute("aria-label"))).toEqual(["PROPERTY"]);
		expect(screen.queryByRole("region", { name: "Welfare and health" })).toBeNull();
		expect(screen.getByText("1 of 4 classifications.")).toBeTruthy();
		fireEvent.change(box, { target: { value: "zzz" } });
		expect(screen.getByText("No classification has those letters.")).toBeTruthy();
	});
});
