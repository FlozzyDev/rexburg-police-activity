import { toCsv } from "../../../src/api/csv";
import type { Filters, ReportRow } from "../../../src/api/types";
import { SOURCE_PAGE } from "./sources";

export type FileKind = "csv" | "json";

export function downloadName(filters: Pick<Filters, "from" | "to">, kind: FileKind): string {
	return `rexburg-police-activity-${filters.from ?? "all"}-${filters.to ?? "all"}.${kind}`;
}

// `rows` oldest first, as they are written.
export function fileBody(kind: FileKind, rows: ReportRow[], retrieved: string): Blob {
	if (kind === "csv") return new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" });
	const body = { source: SOURCE_PAGE, retrieved, total: rows.length, records: rows };
	return new Blob([JSON.stringify(body)], { type: "application/json" });
}

export function saveFile(name: string, blob: Blob) {
	const url = URL.createObjectURL(blob);
	const link = document.createElement("a");
	link.href = url;
	link.download = name;
	link.click();
	// Some browsers read the file after the click returns.
	setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function saveReports(name: string, kind: FileKind, rows: ReportRow[]) {
	saveFile(name, fileBody(kind, rows, new Date().toISOString()));
}
