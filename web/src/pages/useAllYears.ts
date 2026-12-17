import { useMemo } from "react";
import type { MetaResponse } from "../../../src/api/types";
import { monthBuckets, weekBuckets } from "../lib/brush";
import { cachedReports } from "../lib/dataset";
import type { DataRange } from "../lib/explore";
import { coverage, shares as sealShares, tallyByClassification } from "../seals/seal";

// What Explore draws from every year at once, when they are all in the browser: the timeline's
// weeks and a classification's seal. Nothing here asks for a year.
export function useAllYears(
	meta: MetaResponse | null,
	range: DataRange | null,
	published: readonly string[],
	classification: string | null,
) {
	const months = meta?.months;
	// The timeline counts weeks once every year is loaded; months from the counts until then.
	const all = published.length > 0 ? cachedReports(published) : null;
	const allCount = all?.length ?? -1;
	// biome-ignore lint/correctness/useExhaustiveDependencies: `all` is a new list each render; its length marks a change.
	const weeks = useMemo(
		() =>
			all && range
				? weekBuckets(
						range,
						all.map((p) => p.report.date),
						published,
					)
				: null,
		[allCount, range?.first, range?.last, published],
	);
	// The seal's shares, corrected for the days published, as the field guide draws them.
	// biome-ignore lint/correctness/useExhaustiveDependencies: as above.
	const shares = useMemo(() => {
		if (!all || !range || !months || classification === null) return null;
		const mine = all.map((p) => p.report).filter((r) => r.classification === classification);
		const tally = tallyByClassification(mine).get(classification);
		const cover = coverage(
			months.map((m) => m.month),
			range.first,
			range.last,
		);
		return tally ? sealShares(tally, cover) : null;
	}, [allCount, range?.first, range?.last, months, classification]);
	const seal = (() => {
		const entry = meta?.classifications.find((c) => c.classification === classification);
		if (!meta || !entry) return null;
		const largest = Math.max(0, ...meta.classifications.map((c) => c.count));
		return { group: entry.group, count: entry.count, largest, shares };
	})();

	// biome-ignore lint/correctness/useExhaustiveDependencies: the counts change only with meta.
	const monthColumns = useMemo(
		() => (range && months ? monthBuckets(range, months, published) : []),
		[months, published],
	);
	return { weeks, monthColumns, seal };
}
