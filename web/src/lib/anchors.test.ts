import { expect, it } from "vitest";
import data from "../data/glossary.json";
import { guideAnchor } from "./anchors";

it("gives every classification in the glossary its own anchor, the cut-off spelling numbered", () => {
	const anchors = data.entries.map((e) => guideAnchor(e.classification));
	expect(new Set(anchors).size).toBe(anchors.length);
	expect(guideAnchor("TRAFFIC (CRIMINAL VIOLATION)")).toBe("traffic-criminal-violation");
	expect(guideAnchor("TRAFFIC (CRIMINAL VIOLATION")).toBe("traffic-criminal-violation-2");
	expect(guideAnchor("")).toBe("no-classification");
	expect(guideAnchor("DUI / ALCOHOL")).toBe("dui-alcohol");
});
