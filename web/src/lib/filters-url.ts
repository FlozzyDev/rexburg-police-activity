import { isRealDate } from "../../../src/api/filters";
import type { Filters, Sort } from "../../../src/api/types";
import { GROUPS } from "./groups";
import { isSearchable, MAX_Q } from "./query";

const MAX_PAGE = 100_000;

// What the Explore page shows, as its address holds it. `compare` is period B, from cfrom and cto.
export type View = {
	filters: Filters;
	page: number;
	sort: Sort;
	compare?: { from: string; to: string };
};

export const NO_FILTERS: Filters = { groups: [], classifications: [] };

const GROUP_IDS = new Set<string>(GROUPS.map((g) => g.id));

function unique(values: string[]): string[] {
	return [...new Set(values)];
}

function trimmed(params: URLSearchParams, name: string): string | undefined {
	const value = params.get(name)?.trim();
	return value ? value : undefined;
}

// Anything malformed is left out, so a hand-edited address still opens. Choices that are well
// formed but do not fit together (a "from" after "to") are kept, so the page can explain them.
export function parseView(params: URLSearchParams): View {
	const from = trimmed(params, "from");
	const to = trimmed(params, "to");
	const q = trimmed(params, "q");
	const filters: Filters = {
		groups: unique(params.getAll("group").filter((g) => GROUP_IDS.has(g))),
		classifications: unique(
			params
				.getAll("classification")
				.map((c) => c.trim().replace(/\s+/g, " ").toUpperCase())
				.filter((c) => c !== ""),
		),
	};
	if (from !== undefined && isRealDate(from)) filters.from = from;
	if (to !== undefined && isRealDate(to)) filters.to = to;
	if (q !== undefined && q.length <= MAX_Q && isSearchable(q)) filters.q = q;

	const pageText = trimmed(params, "page") ?? "";
	const page = /^\d+$/.test(pageText) ? Number(pageText) : 1;
	const view: View = {
		filters,
		page: page >= 1 && page <= MAX_PAGE ? page : 1,
		sort: trimmed(params, "sort") === "oldest" ? "oldest" : "newest",
	};
	const cfrom = trimmed(params, "cfrom");
	const cto = trimmed(params, "cto");
	if (cfrom && cto && isRealDate(cfrom) && isRealDate(cto) && cfrom <= cto)
		view.compare = { from: cfrom, to: cto };
	return view;
}

// The parts of an address that were given but could not be read, so the page can say so.
export function unreadParts(params: URLSearchParams): string[] {
	const view = parseView(params);
	const given = (name: string) => trimmed(params, name) !== undefined;
	const out: string[] = [];
	if (given("from") && !view.filters.from) out.push("from");
	if (given("to") && !view.filters.to) out.push("to");
	if (given("q") && !view.filters.q) out.push("q");
	if (given("page") && view.page === 1 && trimmed(params, "page") !== "1") out.push("page");
	if ((given("cfrom") || given("cto")) && !view.compare) out.push("cfrom and cto");
	const groups = params.getAll("group").filter((g) => g.trim() !== "");
	if (groups.some((g) => !GROUP_IDS.has(g))) out.push("group");
	return out;
}

function filterParams(filters: Filters): URLSearchParams {
	const params = new URLSearchParams();
	if (filters.from) params.set("from", filters.from);
	if (filters.to) params.set("to", filters.to);
	for (const g of filters.groups) params.append("group", g);
	for (const c of filters.classifications) params.append("classification", c);
	if (filters.q) params.set("q", filters.q);
	return params;
}

// The filters alone. Defaults are left out.
export function filterQuery(filters: Filters): string {
	return filterParams(filters).toString();
}

export function viewQuery(view: View): string {
	const params = filterParams(view.filters);
	if (view.sort === "oldest") params.set("sort", "oldest");
	if (view.page > 1) params.set("page", String(view.page));
	if (view.compare) {
		params.set("cfrom", view.compare.from);
		params.set("cto", view.compare.to);
	}
	return params.toString();
}

export function hasFilters(filters: Filters): boolean {
	return filterQuery(filters) !== "";
}
