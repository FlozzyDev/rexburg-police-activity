import { describe, expect, it } from "vitest";
import { KNOWN_CLASSIFICATIONS } from "./classifications";
import { CLASSIFICATION_GROUPS, GROUPS, groupOf } from "./groups";

describe("groups", () => {
	it("lists seven groups with unique ids, ending in other", () => {
		const ids = GROUPS.map((g) => g.id);
		expect(ids).toEqual([
			"service",
			"traffic",
			"property",
			"disturbances",
			"welfare",
			"people",
			"other",
		]);
	});

	it("places every known classification explicitly", () => {
		const unplaced = KNOWN_CLASSIFICATIONS.filter((c) => !Object.hasOwn(CLASSIFICATION_GROUPS, c));
		expect(unplaced).toEqual([]);
	});

	it("places nothing that is not a known classification", () => {
		const extra = Object.keys(CLASSIFICATION_GROUPS).filter(
			(c) => !KNOWN_CLASSIFICATIONS.includes(c),
		);
		expect(extra).toEqual([]);
	});

	it("maps every placement to a listed group", () => {
		const ids = new Set(GROUPS.map((g) => g.id));
		for (const group of Object.values(CLASSIFICATION_GROUPS)) expect(ids.has(group)).toBe(true);
	});

	it("puts sample classifications where expected", () => {
		expect(groupOf("TRAFFIC ACCIDENT")).toBe("traffic");
		expect(groupOf("TRAFFIC (CRIMINAL VIOLATION")).toBe("traffic");
		expect(groupOf("PUBLIC SERVICE")).toBe("service");
		expect(groupOf("THEFT")).toBe("property");
		expect(groupOf("FAMILY DISTURBANCE")).toBe("disturbances");
		expect(groupOf("MENTAL SUBJECT")).toBe("welfare");
		expect(groupOf("ASSAULT")).toBe("people");
		expect(groupOf("SUSPICIOUS")).toBe("service");
		expect(groupOf("WARRANT")).toBe("other");
	});

	it("files classifications by what their reports usually are, not by their names", () => {
		expect(groupOf("SECURITY CHECK")).toBe("welfare");
		expect(groupOf("MEDICAL")).toBe("welfare");
		expect(groupOf("MISSING PERSON")).toBe("welfare");
		expect(groupOf("MISCELLANEOUS")).toBe("welfare");
		expect(groupOf("PROPERTY")).toBe("service");
		expect(groupOf("OBSTRUCT JUSTICE")).toBe("disturbances");
		expect(groupOf("DEPARTMENT INFO")).toBe("other");
		expect(groupOf("BURGLARY")).toBe("property");
	});

	it("ignores case and extra whitespace", () => {
		expect(groupOf("  traffic   accident ")).toBe("traffic");
		expect(groupOf("Agency\tAssist")).toBe("service");
		expect(groupOf("health/safety")).toBe("welfare");
	});

	it("sends unknown and empty classifications to other", () => {
		expect(groupOf("")).toBe("other");
		expect(groupOf("   ")).toBe("other");
		expect(groupOf("NOT A CLASSIFICATION")).toBe("other");
		expect(groupOf("constructor")).toBe("other");
	});
});
