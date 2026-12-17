import type { CSSProperties } from "react";
import type { Ends } from "../components/TransitionRouter";
import { groupAnchor } from "./anchors";
import type { Place } from "./page-move";

// The elements that carry over from one page to the next. Each pair has a name, used only while a
// change runs between the two pages that show it, so a page never holds the same name twice.

const either = (ends: Ends, test: (place: Place) => boolean) => test(ends.from) || test(ends.to);

// A month's tile on the wall becomes its page's headline, and the tile's figure the page's figure.
export const monthBox = (month: string) => `month-${month}`;
export const monthFigure = (month: string) => `month-${month}-figure`;

export function monthShared(month: string): (ends: Ends) => boolean {
	return (ends) =>
		either(ends, (p) => p.pathname === "/months") &&
		either(ends, (p) => p.pathname === `/months/${month}`);
}

// A group's band on the Overview becomes its field in the Field guide.
export const groupBox = (group: string) => `group-${group}`;

export function groupShared(group: string): (ends: Ends) => boolean {
	return (ends) =>
		either(ends, (p) => p.pathname === "/") &&
		either(ends, (p) => p.pathname === "/guide" && p.hash === `#${groupAnchor(group)}`);
}

// A box (a tile, a band) keeps its words at their size while it grows; a figure scales with it.
export function sharedStyle(name: string | undefined, kind: "box" | "figure"): CSSProperties {
	if (!name) return {};
	return {
		viewTransitionName: name,
		viewTransitionClass: kind === "box" ? "shared-box" : undefined,
	} as CSSProperties;
}
