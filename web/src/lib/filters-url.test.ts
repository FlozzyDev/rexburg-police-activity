import { describe, expect, it } from "vitest";
import { filterQuery, hasFilters, parseView, viewQuery } from "./filters-url";

const parse = (query: string) => parseView(new URLSearchParams(query));

describe("parseView", () => {
	it("reads every filter by the API's own names", () => {
		expect(
			parse(
				"from=2026-01-01&to=2026-06-30&group=traffic&group=property&classification=theft&q=bicycle&page=3&sort=oldest",
			),
		).toEqual({
			filters: {
				from: "2026-01-01",
				to: "2026-06-30",
				groups: ["traffic", "property"],
				classifications: ["THEFT"],
				q: "bicycle",
			},
			page: 3,
			sort: "oldest",
		});
	});

	it("drops what is malformed instead of guessing", () => {
		expect(
			parse("from=2026-02-30&to=12/01/2026&group=crime&group=traffic&page=0&sort=random&q=%20"),
		).toEqual({
			filters: { groups: ["traffic"], classifications: [] },
			page: 1,
			sort: "newest",
		});
		expect(parse("page=2.5").page).toBe(1);
		expect(parse("from=2024-02-29&to=2026-02-29").filters).toEqual({
			from: "2024-02-29",
			groups: [],
			classifications: [],
		});
		expect(parse("page=100001").page).toBe(1);
		expect(parse(`q=${"a".repeat(101)}`).filters.q).toBeUndefined();
		expect(parse("q=!!!").filters.q).toBeUndefined();
		expect(parse("q=bike!").filters.q).toBe("bike!");
	});

	it("keeps a from after a to, so the API can say what is wrong", () => {
		expect(parse("from=2026-06-01&to=2026-01-01").filters).toMatchObject({
			from: "2026-06-01",
			to: "2026-01-01",
		});
	});

	it("writes classifications as the API compares them, once each", () => {
		expect(
			parse("classification=traffic%20%20accident&classification=TRAFFIC+ACCIDENT&classification=")
				.filters.classifications,
		).toEqual(["TRAFFIC ACCIDENT"]);
	});
});

describe("viewQuery", () => {
	it("survives a round trip through the address", () => {
		const query =
			"from=2026-01-01&group=property&classification=THEFT&classification=FRAUD&q=bicycle+lock&sort=oldest&page=4";
		expect(viewQuery(parse(query))).toBe(query);
		expect(parse(viewQuery(parse(query)))).toEqual(parse(query));
	});

	it("leaves the defaults out, so an unfiltered first page is a bare address", () => {
		expect(viewQuery(parse("page=1&sort=newest"))).toBe("");
		expect(hasFilters(parse("page=3&sort=oldest").filters)).toBe(false);
	});

	it("puts the filters in one order whatever order they came in", () => {
		expect(viewQuery(parse("q=bicycle&group=property&from=2026-01-01"))).toBe(
			"from=2026-01-01&group=property&q=bicycle",
		);
	});

	it("gives the summary and downloads the filters without the paging", () => {
		expect(filterQuery(parse("group=traffic&page=2&sort=oldest").filters)).toBe("group=traffic");
	});
});
