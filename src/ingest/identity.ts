import type { ReportRecord } from "./types";

const SEPARATOR = "\u001f";

function normalise(value: string): string {
	return value.replace(/\s+/g, " ").trim().toUpperCase();
}

export function recordKey(record: ReportRecord): string {
	return [record.date, normalise(record.classification), normalise(record.synopsis)].join(
		SEPARATOR,
	);
}

export function recordId(record: ReportRecord, occurrence: number): string {
	return fnv1a64(`${recordKey(record)}${SEPARATOR}${occurrence}`);
}

// 64-bit FNV-1a over UTF-16 code units, kept as two 32-bit halves so it needs no BigInt.
// The prime is 2^40 + 0x1b3, so multiplying by it is (x * 0x1b3) + (lo << 40).
export function fnv1a64(text: string): string {
	let hi = 0xcbf29ce4;
	let lo = 0x84222325;
	for (let i = 0; i < text.length; i++) {
		lo = (lo ^ text.charCodeAt(i)) >>> 0;
		const loProduct = lo * 0x1b3;
		const carry = Math.floor(loProduct / 0x100000000);
		hi = (Math.imul(hi, 0x1b3) + (lo << 8) + carry) >>> 0;
		lo = loProduct >>> 0;
	}
	return hi.toString(16).padStart(8, "0") + lo.toString(16).padStart(8, "0");
}
