export type ReportRecord = { date: string; classification: string; synopsis: string };

export type ParsedReport = {
	created: string | null;
	range: { from: string; to: string } | null;
	statedTotal: number | null;
	records: ReportRecord[];
	// Anything that stops the file being stored.
	problems: string[];
	// Worth recording but no reason to refuse the file.
	notes: string[];
	// Classifications not in the known list that have the shape of one, in order of first use.
	newClassifications: NewClassification[];
	// Known classifications whose rows often open with the same capitalized words. A note only.
	possibleClassifications: PossibleClassification[];
};

// `uncertain` when the name has too few rows, or ends in a token a synopsis often starts with, to
// be sure it is whole.
export type NewClassification = { name: string; rows: number; uncertain: boolean };

export type PossibleClassification = { name: string; rows: number };
