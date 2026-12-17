import type { MetaResponse } from "../../../src/api/types";
import { formatDate } from "./format";

export type ChipStep = 1 | 2 | 3;

// Three sizes on a log scale of the largest count: the counts run from one report to well over a
// thousand, so equal steps of the count would leave almost every chip at the smallest size.
export function chipStep(count: number, largest: number): ChipStep {
	if (largest <= 1 || count >= largest) return 3;
	const share = Math.log(Math.max(1, count)) / Math.log(largest);
	return share >= 2 / 3 ? 3 : share >= 1 / 3 ? 2 : 1;
}

// The index of the section being read: the last whose top has passed `line`, else the first.
export function currentSection(tops: readonly number[], line: number): number {
	let current = 0;
	tops.forEach((top, i) => {
		if (top <= line) current = i;
	});
	return current;
}

export type DateSpan = { value: string; label: string };

// "2024–26", short enough for the margin column, with the first and last dates written out under it.
export function dateSpan(meta: Pick<MetaResponse, "firstDate" | "lastDate">): DateSpan | null {
	if (!meta.firstDate || !meta.lastDate) return null;
	const a = meta.firstDate.slice(0, 4);
	const b = meta.lastDate.slice(0, 4);
	return {
		value: a === b ? a : `${a}–${b.slice(2)}`,
		label: `${formatDate(meta.firstDate)} to ${formatDate(meta.lastDate)}`,
	};
}
