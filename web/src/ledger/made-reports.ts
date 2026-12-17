import type { ReportRow } from "../../../src/api/types";
import { GROUPS } from "../lib/groups";
import { daysInMonth, pad2 } from "./dates";

// Made-up reports for the ledger's tests: `perDay(n)` reports on the nth day from `from` to `to`.
export function made(from: string, to: string, perDay: (n: number) => number): ReportRow[] {
	const out: ReportRow[] = [];
	let y = Number(from.slice(0, 4));
	let m = Number(from.slice(5, 7));
	let d = Number(from.slice(8, 10));
	for (let n = 0; ; n++) {
		const date = `${y}-${pad2(m)}-${pad2(d)}`;
		if (date > to) return out;
		for (let k = 0; k < perDay(n); k++) {
			const group = GROUPS[(n + k) % GROUPS.length]?.id ?? "other";
			out.push({
				id: `${date}-${k}`,
				date,
				classification: "PUBLIC SERVICE",
				group,
				synopsis: `Report ${k} of ${date}.`,
			});
		}
		if (++d > daysInMonth(`${y}-${pad2(m)}`)) {
			d = 1;
			if (++m > 12) {
				m = 1;
				y++;
			}
		}
	}
}
