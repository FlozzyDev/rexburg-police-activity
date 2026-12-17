import { useEffect, useMemo, useState } from "react";
import type { MonthCount, ReportRow, YearData } from "../../../src/api/types";
import { ApiError, getJson } from "./api";
import { type Prepared, prepare } from "./query";

// Each year is asked for once a visit and kept. A failed year is forgotten, so it can be asked again.
const loading = new Map<string, Promise<Prepared[]>>();
const loaded = new Map<string, Prepared[]>();

// A 404 is a year with no reports, so it is an empty year, not a failure.
function loadYear(year: string): Promise<Prepared[]> {
	let promise = loading.get(year);
	if (!promise) {
		promise = getJson<YearData>(`/api/data/${year}`)
			.then(
				(data) => prepare(data.months.flatMap((m) => m.reports)),
				(error: unknown) => {
					if (error instanceof ApiError && error.status === 404) return [];
					throw error;
				},
			)
			.then((prepared) => {
				loaded.set(year, prepared);
				return prepared;
			});
		promise.catch(() => loading.delete(year));
		loading.set(year, promise);
	}
	return promise;
}

export async function loadReports(years: readonly string[]): Promise<ReportRow[]> {
	const parts = await Promise.all(years.map(loadYear));
	return parts.flat().map((p) => p.report);
}

// The years' reports when every one is already loaded, without asking for any.
export function cachedReports(years: readonly string[]): Prepared[] | null {
	const parts = years.map((y) => loaded.get(y));
	return parts.every((p) => p !== undefined) ? parts.flat() : null;
}

export function forgetYears() {
	loading.clear();
	loaded.clear();
}

// The years that have reports between two dates; an open end is the data's own end.
export function yearsBetween(
	months: readonly MonthCount[],
	from: string | undefined,
	to: string | undefined,
): string[] {
	const first = from?.slice(0, 7);
	const last = to?.slice(0, 7);
	const years = months
		.filter(
			(m) => (first === undefined || m.month >= first) && (last === undefined || m.month <= last),
		)
		.map((m) => m.month.slice(0, 4));
	return [...new Set(years)].sort();
}

export type YearFailure = { year: string; error: ApiError };

export type Dataset = {
	// Every report of the asked years, in date order; only complete when nothing is loading or failed.
	reports: Prepared[];
	loading: string[];
	failed: YearFailure[];
	retry: () => void;
};

// Loaded years are read from the cache on every render, so a year another page already loaded
// is ready at once; only failures belong to this hook.
export function useDataset(years: readonly string[]): Dataset {
	const key = years.join(",");
	const [failures, setFailures] = useState<ReadonlyMap<string, ApiError>>(new Map());
	const [arrived, setArrived] = useState(0);
	const [attempt, setAttempt] = useState(0);

	// biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` asks again for failed years.
	useEffect(() => {
		let live = true;
		for (const year of key === "" ? [] : key.split(",")) {
			if (loaded.has(year)) continue;
			loadYear(year).then(
				() => {
					if (live) setArrived((n) => n + 1);
				},
				(error: unknown) => {
					if (!live) return;
					const failure =
						error instanceof ApiError
							? error
							: new ApiError("network", "The data could not be loaded.");
					setFailures((now) => new Map(now).set(year, failure));
				},
			);
		}
		return () => {
			live = false;
		};
	}, [key, attempt]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: `arrived` marks a change in the cache.
	return useMemo(() => {
		let reports: Prepared[] = [];
		const pending: string[] = [];
		const failed: YearFailure[] = [];
		for (const year of key === "" ? [] : key.split(",")) {
			const ready = loaded.get(year);
			const error = failures.get(year);
			if (ready) reports = reports.concat(ready);
			else if (error) failed.push({ year, error });
			else pending.push(year);
		}
		const retry = () => {
			setFailures(new Map());
			setAttempt((n) => n + 1);
		};
		return { reports, loading: pending, failed, retry };
	}, [key, failures, arrived]);
}
