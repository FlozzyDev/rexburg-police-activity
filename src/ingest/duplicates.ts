import type { ReportRecord } from "./types";

// A row the department marked as a duplicate of another case, or as one to delete, is a short
// note. A report that only mentions a duplicate or a deletion goes on to describe an incident, and
// the shortest of those in the published files is far longer than the longest note.
export const MARKED_DUPLICATE_MAX_LENGTH = 160;

// SQL LIKE patterns, case-insensitive: migration 0007 removes stored rows with the same rule,
// and its test runs it against every real wording.
export const MARKED_DUPLICATE_PATTERNS = [
	"%duplicat%",
	"delete%",
	"%please delete%",
	"%can be deleted%",
	"%needs to be deleted%",
] as const;

const MATCHERS = MARKED_DUPLICATE_PATTERNS.map(
	(pattern) => new RegExp(`^${pattern.split("%").map(escapeRegExp).join("[\\s\\S]*")}$`, "i"),
);

export function isMarkedDuplicate(record: ReportRecord): boolean {
	const { synopsis } = record;
	return (
		synopsis.length <= MARKED_DUPLICATE_MAX_LENGTH &&
		MATCHERS.some((matcher) => matcher.test(synopsis))
	);
}

function escapeRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
