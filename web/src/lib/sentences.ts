import type { MonthResponse, OverviewResponse, WeekdayCount } from "../../../src/api/types";
import { weekdayColumns } from "../charts/items";
import { formatDate, formatMonth, formatNumber, formatPercent, reports } from "./format";
import { groupInfo } from "./groups";
import { busiestDaySentence, difference } from "./month-sentences";

const FRACTIONS: { value: number; words: string }[] = [
	{ value: 1 / 4, words: "a quarter" },
	{ value: 1 / 3, words: "a third" },
	{ value: 1 / 2, words: "half" },
	{ value: 2 / 3, words: "two thirds" },
	{ value: 3 / 4, words: "three quarters" },
];

// Within ABOUT of a fraction it is "about"; up to NEAR beyond it "just over", up to NEAR short of
// it "nearly". Anything further from every fraction is written as a percentage.
const ABOUT = 0.015;
const NEAR = 0.035;

// 0.326 -> "about a third", 0.47 -> "nearly half", 0.6 -> "60%". Below a quarter the margins
// would be too wide a part of the fraction, so a small share is always a percentage.
export function shareWords(share: number): string {
	if (share < 1 / 4 - ABOUT) return formatPercent(share);
	let best = FRACTIONS[0] as (typeof FRACTIONS)[number];
	for (const f of FRACTIONS) {
		if (Math.abs(share - f.value) < Math.abs(share - best.value)) best = f;
	}
	const off = share - best.value;
	if (Math.abs(off) <= ABOUT) return `about ${best.words}`;
	if (off > 0 && off <= NEAR) return `just over ${best.words}`;
	if (off < 0 && -off <= NEAR) return `nearly ${best.words}`;
	return formatPercent(share);
}

// "2026-01", "2026-12" -> "January to December 2026"; across years both carry their year.
export function monthSpan(from: string, to: string): string {
	if (from === to) return formatMonth(from);
	const [fromName] = formatMonth(from).split(" ");
	if (from.slice(0, 4) === to.slice(0, 4)) return `${fromName} to ${formatMonth(to)}`;
	return `${formatMonth(from)} to ${formatMonth(to)}`;
}

// "2026-12-15" -> "1 to 15 December 2026"
export function daysSoFar(through: string): string {
	return `1 to ${formatDate(through)}`;
}

// What service and assistance work mostly is, in the words of its group description.
const SERVICE_EXAMPLES =
	"front-desk services such as fingerprinting, lost and found, and help for other agencies";

export function overviewLead(o: OverviewResponse): string {
	const sentences: string[] = [];
	if (o.latestMonth) {
		sentences.push(
			`In ${formatMonth(o.latestMonth.month)} the Rexburg Police Department recorded ${reports(o.latestMonth.count)}.`,
		);
	} else if (o.currentMonth) {
		sentences.push(
			`From ${daysSoFar(o.currentMonth.through)} the Rexburg Police Department recorded ${reports(o.currentMonth.count)}.`,
		);
	}
	const total = o.recent.byGroup.reduce((sum, g) => sum + g.count, 0);
	const service = o.recent.byGroup.find((g) => g.group === "service")?.count ?? 0;
	if (total > 0 && service > 0) {
		sentences.push(
			`Across the latest twelve months of reports, ${monthSpan(o.recent.from, o.recent.to)}, ${shareWords(service / total)} were ${groupInfo("service").name.toLowerCase()}: ${SERVICE_EXAMPLES}.`,
		);
	}
	return sentences.join(" ");
}

// A partial month, compared only with the same days of the month before.
export function soFarSentence(m: MonthResponse): string {
	const first = `There are ${reports(m.total)} from ${daysSoFar(m.through)}`;
	const before = m.previousMonth;
	if (!before || before.throughDay === null) return `${first}.`;
	return `${first}, ${difference(before, m.month)}.`;
}

export function reviewSentence(m: MonthResponse): string {
	const first = `There are ${reports(m.total)} for ${formatMonth(m.month)}`;
	const before = m.previousMonth;
	const total = before ? `${first}, ${difference(before, m.month)}.` : `${first}.`;
	const busiest = busiestDaySentence(m.byDay);
	return busiest ? `${total} ${busiest}` : total;
}

function days(names: string[]): string {
	return names.join(" and ");
}

// Names the day or two days with the most and the fewest reports; more ties than that say nothing.
export function weekdaySentence(byWeekday: readonly WeekdayCount[]): string | null {
	const columns = weekdayColumns(byWeekday);
	const values = columns.map((c) => c.value);
	const top = Math.max(...values);
	const bottom = Math.min(...values);
	if (top === bottom) return null;
	const most = columns.filter((c) => c.value === top).map((c) => c.name);
	const fewest = columns.filter((c) => c.value === bottom).map((c) => c.name);
	if (most.length > 2 || fewest.length > 2) return null;
	const each = (names: string[]) => (names.length > 1 ? " each" : "");
	return `${days(most)} ${most.length > 1 ? "have" : "has"} the most reports, ${formatNumber(top)}${each(most)}, and ${days(fewest)} the fewest, ${formatNumber(bottom)}${each(fewest)}.`;
}
