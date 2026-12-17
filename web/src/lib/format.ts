export const MONTHS = [
	"January",
	"February",
	"March",
	"April",
	"May",
	"June",
	"July",
	"August",
	"September",
	"October",
	"November",
	"December",
];

const numbers = new Intl.NumberFormat("en-US");

export function formatNumber(n: number): string {
	return numbers.format(n);
}

function monthOf(mm: string): string {
	const name = MONTHS[Number(mm) - 1];
	if (name === undefined) throw new RangeError(`Not a month: ${mm}`);
	return name;
}

// "2026-12" -> "December 2026"
export function formatMonth(month: string): string {
	const [year, mm] = month.split("-");
	return `${monthOf(mm ?? "")} ${year}`;
}

// "2026-12-05" -> "5 December 2026". Read as text: there is no time zone in the data.
export function formatDate(date: string): string {
	const [year, mm, dd] = date.split("-");
	return `${Number(dd)} ${monthOf(mm ?? "")} ${year}`;
}

// "2026-11-19" -> "19 November"
export function dayAndMonth(date: string): string {
	const [, mm, dd] = date.split("-");
	return `${Number(dd)} ${monthOf(mm ?? "")}`;
}

// 1 -> "1 report", 216 -> "216 reports"
export function reports(n: number): string {
	return `${formatNumber(n)} ${n === 1 ? "report" : "reports"}`;
}

// 0.4231 -> "42%". A share that rounds to nothing but is not nothing reads "under 1%".
export function formatPercent(share: number): string {
	const rounded = Math.round(share * 100);
	if (rounded === 0 && share > 0) return "under 1%";
	return `${rounded}%`;
}
