import { useEffect, useState } from "react";
import type { MonthResponse } from "../../../src/api/types";
import { getJson } from "../lib/api";

// One month's figures, or null until they arrive, if they fail, or while there is no month to
// ask for. What uses them says less without them rather than showing an error. `settled` is
// false only while the answer is on its way.
export function useMonth(month: string | undefined): {
	month: MonthResponse | null;
	settled: boolean;
} {
	const [got, setGot] = useState<{ asked: string; month: MonthResponse | null } | null>(null);
	useEffect(() => {
		if (!month) return;
		const controller = new AbortController();
		getJson<MonthResponse>(`/api/months/${month}`, controller.signal).then(
			(m) => setGot({ asked: month, month: m }),
			() => {
				if (!controller.signal.aborted) setGot({ asked: month, month: null });
			},
		);
		return () => controller.abort();
	}, [month]);
	const mine = got?.asked === month ? got : null;
	return { month: mine?.month ?? null, settled: !month || mine !== null };
}
