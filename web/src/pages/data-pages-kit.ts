import { vi } from "vitest";
import type { MetaResponse, StatusResponse } from "../../../src/api/types";

const months = (year: string, counts: number[]) =>
	counts.map((count, i) => ({ month: `${year}-${String(i + 1).padStart(2, "0")}`, count }));

export const META: MetaResponse = {
	firstDate: "2024-01-01",
	lastDate: "2026-12-15",
	total: 9032,
	groups: [
		{ id: "traffic", name: "Traffic", description: "Crashes.", count: 1697 },
		{ id: "service", name: "Service and assistance", description: "Help.", count: 1400 },
	],
	classifications: [
		{ classification: "AGENCY ASSIST", group: "service", count: 500 },
		{ classification: "PUBLIC SERVICE", group: "service", count: 900 },
		{ classification: "TRAFFIC ACCIDENT", group: "traffic", count: 1697 },
		{ classification: "FOUND PROPERTY", group: "service", count: 3 },
	],
	months: [...months("2024", Array(12).fill(400)), ...months("2026", Array(12).fill(300))],
	setAside: 35,
	lastChecked: null,
	lastUpdated: null,
};

export const STATUS: StatusResponse = {
	lastCheck: "2026-12-14T14:00:02.000Z",
	lastIngest: null,
	files: [
		{
			label: "2026 November Daily Activity Report",
			url: "https://aptg.co/LTBGZD",
			from: "2026-11-01",
			to: "2026-11-30",
			firstDate: null,
			lastDate: null,
			newClassifications: [],
			possibleClassifications: [],
			markedDuplicates: 0,
			statedTotal: 327,
			status: "refused",
			lastRead: "2026-12-16T20:07:49.012Z",
		},
		{
			label: "2025 Daily Activity Report",
			url: "https://aptg.co/TC5Y55",
			from: "2026-01-01",
			to: "2026-12-31",
			firstDate: "2026-01-01",
			lastDate: "2026-03-16",
			newClassifications: [],
			possibleClassifications: [],
			markedDuplicates: 0,
			statedTotal: 827,
			status: "ok",
			lastRead: "2026-12-16T20:07:49.012Z",
		},
		{
			label: "2026 January Daily Activity Report",
			url: "https://aptg.co/qpC727",
			from: "2026-01-01",
			to: "2026-01-31",
			firstDate: "2026-01-01",
			lastDate: "2026-01-31",
			newClassifications: [],
			possibleClassifications: [],
			markedDuplicates: 5,
			statedTotal: 362,
			status: "ok",
			lastRead: "2026-12-16T20:07:49.012Z",
		},
		{
			label: "2024 Daily Activity Report",
			url: "https://5il.co/3jh7b",
			from: "2024-01-01",
			to: "2024-12-31",
			firstDate: "2024-01-01",
			lastDate: "2024-12-31",
			newClassifications: [],
			possibleClassifications: [],
			markedDuplicates: 0,
			statedTotal: 5026,
			status: "ok",
			lastRead: "2026-12-16T20:07:49.012Z",
		},
	],
};

// Answers each path from `routes`; a path in `failing` answers 500, `pending` never answers.
export function serve(
	routes: Record<string, unknown>,
	{ failing = [], pending = [] }: { failing?: string[]; pending?: string[] } = {},
) {
	const fetch = vi.fn(async (path: string) => {
		if (pending.includes(path)) return new Promise<Response>(() => {});
		if (failing.includes(path)) {
			return new Response(JSON.stringify({ error: "The database is not answering." }), {
				status: 500,
			});
		}
		const body = routes[path];
		if (body === undefined) return new Response("{}", { status: 404 });
		return new Response(JSON.stringify(body), { status: 200 });
	});
	vi.stubGlobal("fetch", fetch);
	return fetch;
}
