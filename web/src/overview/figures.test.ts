import { describe, expect, it } from "vitest";
import type { OverviewResponse, ReportRow } from "../../../src/api/types";
import { groupBands, heroFigure, heroLead, recentSpan } from "./figures";
import { META, OVERVIEW } from "./fixtures";

const report = (date: string, group: string): ReportRow => ({
	id: `${date}-${group}`,
	date,
	classification: "PUBLIC SERVICE",
	group,
	synopsis: "",
});

describe("the hero", () => {
	it("is the latest whole month, or the month so far before there is one", () => {
		expect(heroFigure(OVERVIEW)).toEqual({ value: 327, label: "reports in November 2026" });
		expect(heroFigure({ ...OVERVIEW, latestMonth: null })).toEqual({
			value: 216,
			label: "reports from 1 to 15 December 2026",
		});
		expect(heroFigure({ ...OVERVIEW, latestMonth: null, currentMonth: null })).toBeNull();
	});

	it("compares the month with the one before and says what most reports are", () => {
		const lead = heroLead(OVERVIEW);
		expect(lead.comparison).toBe("That is 57 fewer than October, which had 384: a fall of 15%.");
		expect(lead.share).toMatch(
			/^Across the latest twelve months of reports, January to December 2026, about a third were service and assistance: /,
		);
		expect(heroLead({ ...OVERVIEW, latestMonth: null }).comparison).toBeNull();
	});

	it("says when the month before has no reports to compare with", () => {
		const o: OverviewResponse = { ...OVERVIEW, latestMonth: { month: "2026-01", count: 352 } };
		expect(heroLead(o).comparison).toBe(
			"There are no reports for December 2025 to compare it with.",
		);
	});
});

describe("the group bands", () => {
	it("are the seven groups in the fixed order with their twelve-month counts and shares", () => {
		const bands = groupBands(OVERVIEW, META, null);
		expect(bands.map((b) => [b.id, b.count, b.share])).toEqual([
			["service", 1317, "about a third"],
			["traffic", 985, "about a quarter"],
			["property", 614, "15%"],
			["disturbances", 563, "14%"],
			["welfare", 193, "5%"],
			["people", 169, "4%"],
			["other", 200, "5%"],
		]);
		expect(bands[0]?.span).toBe("1 January to 15 December 2026");
		expect(bands[0]?.topSpan).toBe("since January 2024");
		expect(bands[0]?.from).toBe("2026-01-01");
		expect(bands[0]?.trend).toBeNull();
	});

	it("keep the three most frequent classifications of each group", () => {
		const [service, traffic, property] = groupBands(OVERVIEW, META, null);
		expect(service?.top.map((c) => c.classification)).toEqual([
			"PUBLIC SERVICE",
			"SECURITY CHECK",
			"AGENCY ASSIST",
		]);
		expect(traffic?.top.map((c) => c.classification)).toEqual(["TRAFFIC ACCIDENT"]);
		expect(property?.top).toEqual([]);
	});

	it("count each group's reports in each of the twelve months, the current one marked partial", () => {
		const rows = [
			report("2024-05-01", "traffic"),
			report("2026-01-04", "traffic"),
			report("2026-01-09", "traffic"),
			report("2026-12-02", "traffic"),
			report("2026-12-02", "service"),
		];
		const traffic = groupBands(OVERVIEW, META, rows)[1];
		expect(traffic?.trend).toHaveLength(12);
		expect(traffic?.trend?.[0]).toEqual({ month: "2026-01", count: 2, partial: false });
		expect(traffic?.trend?.[1]).toEqual({ month: "2026-02", count: 0, partial: false });
		expect(traffic?.trend?.[11]).toEqual({ month: "2026-12", count: 1, partial: true });
		expect(traffic?.top).toEqual([
			{ classification: "PUBLIC SERVICE", group: "traffic", count: 3 },
		]);
		expect(traffic?.topSpan).toBe("1 January to 15 December 2026");
	});

	it("name a whole latest month without a day, and a span across years with both years", () => {
		const whole = { ...OVERVIEW, currentMonth: null };
		expect(recentSpan(whole)).toBe("January to December 2026");
		const across = { ...OVERVIEW, recent: { ...OVERVIEW.recent, from: "2025-01" } };
		expect(recentSpan(across)).toBe("1 January 2025 to 15 December 2026");
	});
});
