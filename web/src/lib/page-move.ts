import { NAV } from "./nav";

export type Place = { pathname: string; hash: string };

// The direction of a page change. Deeper rises over the old page and shallower sinks it again;
// forward and backward wipe across in the header's order; later and earlier slide month to month.
export type Move = "deeper" | "shallower" | "forward" | "backward" | "later" | "earlier";

export const MOVES: readonly Move[] = [
	"deeper",
	"shallower",
	"forward",
	"backward",
	"later",
	"earlier",
];

const REVERSE: Record<Move, Move> = {
	deeper: "shallower",
	shallower: "deeper",
	forward: "backward",
	backward: "forward",
	later: "earlier",
	earlier: "later",
};

const MONTH_PAGE = /^\/months\/(\d{4}-\d{2})$/;

// A path outside the header's sections (the style guide, an unknown address) comes after them.
function section(place: Place): number {
	const first = `/${place.pathname.split("/")[1] ?? ""}`;
	const index = NAV.findIndex((n) => n.to === first);
	return index === -1 ? NAV.length : index;
}

// A month's own page, or an anchor inside a page, is one level below its section.
function level(place: Place): number {
	const parts = place.pathname.split("/").filter(Boolean).length;
	return parts > 1 || place.hash.length > 1 ? 2 : 1;
}

export function moveBetween(from: Place, to: Place): Move {
	const a = from.pathname.match(MONTH_PAGE)?.[1];
	const b = to.pathname.match(MONTH_PAGE)?.[1];
	if (a && b) return b > a ? "later" : "earlier";
	if (level(to) > level(from)) return "deeper";
	if (level(to) < level(from) && section(to) === section(from)) return "shallower";
	return section(to) >= section(from) ? "forward" : "backward";
}

export type Step = {
	// How far the history moved: 1 for a new entry, negative going back, null when unknown.
	delta: number | null;
	from: Place;
	to: Place;
	// The move that made the entry being left, and the one that made the entry arrived at, as
	// history state keeps them; null for an entry opened from its address.
	leaving: Move | null;
	arriving: Move | null;
};

// Back undoes the move that made the entry being left; forward replays the one that made the
// entry arrived at. A new entry, or one with nothing kept, takes the move between the two pages.
export function pageMove({ delta, from, to, leaving, arriving }: Step): Move {
	if (delta !== null && delta < 0 && leaving) return REVERSE[leaving];
	if (delta !== null && delta > 0 && arriving) return arriving;
	return moveBetween(from, to);
}

export function isMove(value: unknown): value is Move {
	return MOVES.includes(value as Move);
}
