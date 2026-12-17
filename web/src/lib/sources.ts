import type { SourceFileStatus } from "../../../src/api/types";

// The department's page that links every report.
export const SOURCE_PAGE = "https://www.rexburg.org/o/police/page/police-activity-summary";

// Oldest first by the dates each file covers; a file whose dates are not known goes last.
export function filesInDateOrder(files: readonly SourceFileStatus[]): SourceFileStatus[] {
	return [...files].sort((a, b) => {
		if (a.from === b.from) return a.label.localeCompare(b.label);
		if (a.from === null) return 1;
		if (b.from === null) return -1;
		return a.from < b.from ? -1 : 1;
	});
}
