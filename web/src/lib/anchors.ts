// Names and links for classifications and groups. No summaries here, so a page that only links
// to the Field guide does not load them.

export function classificationName(classification: string): string {
	return classification === "" ? "No classification" : classification;
}

function slug(text: string): string {
	return text
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "");
}

// A name cut off in the published reports, with a bracket left open (TRAFFIC (CRIMINAL VIOLATION),
// would share its full spelling's anchor; it takes a number, so the two never meet.
export function guideAnchor(classification: string): string {
	const base = slug(classificationName(classification));
	const open =
		(classification.match(/\(/g) ?? []).length > (classification.match(/\)/g) ?? []).length;
	return open ? `${base}-2` : base;
}

export function guideLink(classification: string): string {
	return `/guide#${guideAnchor(classification)}`;
}

// Group anchors carry a prefix, so the group Property and the classification PROPERTY differ.
export function groupAnchor(group: string): string {
	return `group-${group}`;
}
