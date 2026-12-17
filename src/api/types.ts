import type { NewClassification, PossibleClassification } from "../ingest/types";

export type { NewClassification, PossibleClassification };

export type Filters = {
	from?: string;
	to?: string;
	groups: string[];
	classifications: string[];
	q?: string;
};

export type Sort = "newest" | "oldest";

export type ReportRow = {
	id: string;
	date: string;
	classification: string;
	group: string;
	synopsis: string;
};

// The site still names it this way until it filters in the browser (order 020).
export type RecordRow = ReportRow;

// One month's reports, in date order then id.
export type MonthData = { month: string; reports: ReportRow[] };

// The months of one year that have reports.
export type YearData = { year: string; months: MonthData[] };

export type RecordsResponse = {
	total: number;
	page: number;
	pageSize: number;
	records: RecordRow[];
};

export type GroupCount = { group: string; count: number };
export type ClassificationCount = { classification: string; group: string; count: number };
export type MonthCount = { month: string; count: number };
// weekday 0 is Sunday.
export type WeekdayCount = { weekday: number; count: number };
export type DayCount = { date: string; count: number };

export type SummaryResponse = {
	total: number;
	byGroup: GroupCount[];
	byClassification: ClassificationCount[];
	byMonth: MonthCount[];
	byWeekday: WeekdayCount[];
};

export type MetaResponse = {
	firstDate: string | null;
	lastDate: string | null;
	total: number;
	groups: { id: string; name: string; description: string; count: number }[];
	classifications: ClassificationCount[];
	// Only months that have records.
	months: MonthCount[];
	// Rows the department marked as duplicates of another case, not counted in `total`.
	setAside: number;
	lastChecked: string | null;
	lastUpdated: string | null;
};

// A month is partial when it is the latest month and its last record is before the month's last day.
export type OverviewResponse = {
	latestMonth: MonthCount | null;
	sameMonthLastYear: MonthCount | null;
	currentMonth: { month: string; count: number; partial: true; through: string } | null;
	latestYear: { year: string; count: number; partial: boolean; through: string };
	// When the latest year is partial, `count` covers the year before only up to the same day
	// (`through`); otherwise the whole year and `through` is null.
	previousYear: { year: string; count: number; through: string | null } | null;
	// The twelve latest months that have records.
	recent: { from: string; to: string; byGroup: GroupCount[] };
	// Every month from the first to the last; null where no report covers the month.
	byMonth: { month: string; count: number | null }[];
	byWeekday: WeekdayCount[];
};

export type ClassificationChange = {
	classification: string;
	group: string;
	count: number;
	previous: number;
	change: number;
};

export type MonthResponse = {
	month: string;
	total: number;
	partial: boolean;
	through: string;
	byGroup: GroupCount[];
	topClassifications: ClassificationCount[];
	byWeekday: WeekdayCount[];
	// Every day of the month up to `through`.
	byDay: DayCount[];
	busiestDay: DayCount;
	// For a partial month both comparisons cover only days 1 to `throughDay` of the other month;
	// `throughDay` is null when whole months are compared.
	previousMonth: {
		month: string;
		throughDay: number | null;
		total: number;
		change: number;
		rises: ClassificationChange[];
		falls: ClassificationChange[];
	} | null;
	sameMonthLastYear: {
		month: string;
		throughDay: number | null;
		total: number;
		change: number;
	} | null;
};

// One file from the department's page. `status` is "ok" when its records are held, "refused"
// when the file did not pass the checks and nothing from it was stored. `from` and `to` are the
// range its header asks for; `firstDate` and `lastDate` are the dates its rows really run between
// (null when not known). `newClassifications` are those it brought that the site did not know;
// `possibleClassifications` are known ones whose rows often open with the same capitalized words.
// `markedDuplicates` counts its rows the department marked as duplicates; they are not stored.
export type SourceFileStatus = {
	label: string;
	url: string;
	from: string | null;
	to: string | null;
	firstDate: string | null;
	lastDate: string | null;
	newClassifications: NewClassification[];
	possibleClassifications: PossibleClassification[];
	markedDuplicates: number;
	statedTotal: number | null;
	status: string;
	lastRead: string | null;
};

export type StatusResponse = {
	lastCheck: string | null;
	lastIngest: string | null;
	files: SourceFileStatus[];
};
