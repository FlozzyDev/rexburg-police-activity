import { type GroupId, GROUPS as SOURCE } from "../../../src/ingest/groups";

export type GroupInfo = { id: GroupId; name: string; description: string; color: string };

// The fixed order of web/DESIGN.md. A colour belongs to a group, never to a rank or a position.
export const GROUPS: readonly GroupInfo[] = SOURCE.map((g) => ({
	...g,
	color: `var(--data-${g.id})`,
}));

const OTHER = GROUPS.find((g) => g.id === "other") as GroupInfo;

// An id the site does not know is shown as Other, so it is grey and never borrows a colour.
export function groupInfo(id: string): GroupInfo {
	return GROUPS.find((g) => g.id === id) ?? OTHER;
}

export function groupRank(id: string): number {
	return GROUPS.indexOf(groupInfo(id));
}

export function inGroupOrder<T extends { group: string }>(rows: readonly T[]): T[] {
	return [...rows].sort((a, b) => groupRank(a.group) - groupRank(b.group));
}
