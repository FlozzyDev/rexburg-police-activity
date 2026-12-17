import type { ClassificationCount, MetaResponse, StatusResponse } from "../../../src/api/types";
import { coverage, type Shares, shares, tallyByClassification } from "../seals/seal";
import { classificationName } from "./anchors";
import { GROUPS, type GroupInfo } from "./groups";

export type GuideGroup = {
	group: GroupInfo;
	// Reports in the group, whatever the filter shows.
	total: number;
	// The classifications the filter leaves, most frequent first.
	classifications: ClassificationCount[];
};

export function matchesName(classification: string, find: string): boolean {
	const words = find.trim().toUpperCase();
	return classificationName(classification).toUpperCase().includes(words);
}

// The seven groups in their fixed order, each with its classifications.
export function guideGroups(all: readonly ClassificationCount[], find: string): GuideGroup[] {
	return GROUPS.map((group) => {
		const mine = all.filter((c) => c.group === group.id);
		return {
			group,
			total: mine.reduce((sum, c) => sum + c.count, 0),
			classifications: mine
				.filter((c) => matchesName(c.classification, find))
				.sort((a, b) => b.count - a.count || a.classification.localeCompare(b.classification)),
		};
	});
}

// The new classifications some file could not be sure it read whole.
export function uncertainNames(status: StatusResponse | null): Set<string> {
	const names = (status?.files ?? []).flatMap((f) =>
		f.newClassifications.filter((c) => c.uncertain).map((c) => c.name),
	);
	return new Set(names);
}

// The month and weekday shares of every classification, corrected for the days published.
export function sealShares(
	reports: readonly { date: string; classification: string }[],
	meta: Pick<MetaResponse, "months" | "firstDate" | "lastDate">,
): Map<string, Shares> {
	const out = new Map<string, Shares>();
	if (!meta.firstDate || !meta.lastDate) return out;
	const cover = coverage(
		meta.months.map((m) => m.month),
		meta.firstDate,
		meta.lastDate,
	);
	for (const [name, tally] of tallyByClassification(reports)) out.set(name, shares(tally, cover));
	return out;
}
