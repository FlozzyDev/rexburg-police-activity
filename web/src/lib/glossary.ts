import data from "../data/glossary.json";

export type GlossaryEntry = {
	classification: string;
	summary: string;
	typical: string[];
	note?: string;
};

export const METHOD: string = data.method;
export const GLOSSARY: readonly GlossaryEntry[] = data.entries;

// What is said of a classification with no summary written for it, on every page.
export const NO_SUMMARY = "No summary yet.";

const byName = new Map(GLOSSARY.map((e) => [e.classification, e]));

export function glossaryEntry(classification: string): GlossaryEntry | undefined {
	return byName.get(classification);
}

export { classificationName, groupAnchor, guideAnchor, guideLink } from "./anchors";
