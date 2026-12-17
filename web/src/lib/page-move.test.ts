import { describe, expect, it } from "vitest";
import { isMove, moveBetween, type Place, pageMove } from "./page-move";

const at = (path: string): Place => {
	const [pathname = "", hash = ""] = path.split(/(?=#)/);
	return { pathname, hash };
};

describe("moveBetween", () => {
	it("goes deeper from the wall to a month and from the overview to a guide anchor", () => {
		expect(moveBetween(at("/months"), at("/months/2026-11"))).toBe("deeper");
		expect(moveBetween(at("/"), at("/guide#group-traffic"))).toBe("deeper");
	});

	it("comes back up from a month to its wall", () => {
		expect(moveBetween(at("/months/2026-11"), at("/months"))).toBe("shallower");
	});

	it("runs sideways in the header's order between sections", () => {
		expect(moveBetween(at("/"), at("/explore"))).toBe("forward");
		expect(moveBetween(at("/about"), at("/guide"))).toBe("backward");
		expect(moveBetween(at("/months/2026-11"), at("/explore"))).toBe("backward");
		expect(moveBetween(at("/guide#group-traffic"), at("/"))).toBe("backward");
	});

	it("puts a page outside the sections after them", () => {
		expect(moveBetween(at("/about"), at("/styleguide"))).toBe("forward");
		expect(moveBetween(at("/styleguide"), at("/data"))).toBe("backward");
	});

	it("moves from month to month in the direction of time, across years", () => {
		expect(moveBetween(at("/months/2026-11"), at("/months/2026-12"))).toBe("later");
		expect(moveBetween(at("/months/2026-01"), at("/months/2024-12"))).toBe("earlier");
	});
});

describe("pageMove", () => {
	const wall = at("/months");
	const month = at("/months/2026-11");

	it("reverses the move that made the entry being left when going back", () => {
		expect(pageMove({ delta: -1, from: month, to: wall, leaving: "deeper", arriving: null })).toBe(
			"shallower",
		);
		// The kept move wins over the pages: this entry was reached sideways from the wall.
		expect(pageMove({ delta: -1, from: month, to: wall, leaving: "forward", arriving: null })).toBe(
			"backward",
		);
	});

	it("replays the move that made the entry arrived at when going forward", () => {
		expect(pageMove({ delta: 1, from: wall, to: month, leaving: null, arriving: "deeper" })).toBe(
			"deeper",
		);
		expect(pageMove({ delta: 1, from: wall, to: month, leaving: null, arriving: "later" })).toBe(
			"later",
		);
	});

	it("falls back to the pages when history keeps nothing", () => {
		expect(pageMove({ delta: -1, from: month, to: wall, leaving: null, arriving: null })).toBe(
			"shallower",
		);
		expect(pageMove({ delta: null, from: wall, to: month, leaving: "later", arriving: null })).toBe(
			"deeper",
		);
		expect(pageMove({ delta: 1, from: wall, to: month, leaving: "later", arriving: null })).toBe(
			"deeper",
		);
	});
});

it("knows a kept move from anything else in history state", () => {
	expect(isMove("later")).toBe(true);
	expect(isMove("sideways")).toBe(false);
	expect(isMove(undefined)).toBe(false);
});
