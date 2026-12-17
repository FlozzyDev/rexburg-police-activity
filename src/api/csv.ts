import type { ReportRow } from "./types";

// A cell that starts like a formula gets a leading apostrophe so a spreadsheet shows it as text.
function cell(value: string): string {
	const text = /^[=+\-@]/.test(value) ? `'${value}` : value;
	return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv(rows: ReportRow[]): string {
	const lines = [
		"date,classification,group,synopsis,id",
		...rows.map((r) => [r.date, r.classification, r.group, r.synopsis, r.id].map(cell).join(",")),
	];
	return `${lines.join("\r\n")}\r\n`;
}
