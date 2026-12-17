export type GroupId =
	"service" | "traffic" | "property" | "disturbances" | "welfare" | "people" | "other";

export type Group = { id: GroupId; name: string; description: string };

export const GROUPS: readonly Group[] = [
	{
		id: "service",
		name: "Service and assistance",
		description:
			"Services and help the department gives: fingerprinting and notary at the front desk, lost and found, help to other agencies, alarms, animals, fires, and checks on something a resident reported.",
	},
	{
		id: "traffic",
		name: "Traffic",
		description:
			"Crashes, traffic and parking problems, driving under the influence, and towed or abandoned vehicles.",
	},
	{
		id: "property",
		name: "Property",
		description: "Reports of theft, shoplifting, fraud and scams, break-ins, and damaged property.",
	},
	{
		id: "disturbances",
		name: "Disturbances and disputes",
		description:
			"Noise, family and neighbor disputes, civil matters, harassment, broken protection orders, trespassing, and matters involving young people or schools.",
	},
	{
		id: "welfare",
		name: "Welfare and health",
		description:
			"Checks on a person's safety and health: welfare checks, mental health and medical calls, missing people, children found alone, and deaths.",
	},
	{
		id: "people",
		name: "Offenses against people",
		description: "Reports of assault, sexual offenses and threats made against someone.",
	},
	{
		id: "other",
		name: "Other",
		description:
			"Everything else, such as warrants, drugs and alcohol, entries the department kept for reference, and reports published without a classification.",
	},
];

export const CLASSIFICATION_GROUPS: Readonly<Record<string, GroupId>> = {
	"PUBLIC SERVICE": "service",
	"AGENCY ASSIST": "service",
	ASSIST: "service",
	"DEPARTMENT ACTIVITY": "service",
	"FOLLOWUP INVESTIGATION": "service",
	PROPERTY: "service",
	"PROCESS SERVICE": "service",
	ALARM: "service",
	"ANIMAL PROBLEM": "service",
	FIRE: "service",
	"HAZARDOUS SITUATION": "service",
	SUSPICIOUS: "service",

	"TRAFFIC ACCIDENT": "traffic",
	"TRAFFIC PROBLEM": "traffic",
	"TRAFFIC (CRIMINAL VIOLATION)": "traffic",
	"TRAFFIC (CRIMINAL VIOLATION": "traffic",
	DUI: "traffic",
	"PARKING VIOLATION": "traffic",
	"VEHICLE IMPOUND": "traffic",
	"VEHICLE REPOSSESSION": "traffic",
	ABANDONED: "traffic",

	THEFT: "property",
	FRAUD: "property",
	EXTORTION: "property",
	FORGERY: "property",
	EMBEZZLEMENT: "property",
	BURGLARY: "property",
	ARSON: "property",
	"DAMAGED PROPERTY": "property",
	"PROPERTY CRIMES": "property",
	"STOLEN PROPERTY": "property",
	"STOLEN VEHICLE": "property",

	"FAMILY DISTURBANCE": "disturbances",
	"DOMESTIC PROBLEM": "disturbances",
	"CIVIL PROBLEM": "disturbances",
	HARASSMENT: "disturbances",
	"PUBLIC PEACE": "disturbances",
	"PUBLIC ORDER CRIMES": "disturbances",
	TRESPASSING: "disturbances",
	"PRIVACY VIOLATION": "disturbances",
	"JUVENILE PROBLEM": "disturbances",
	"SCHOOL OFFENSES": "disturbances",
	"OBSTRUCT JUSTICE": "disturbances",

	"MENTAL SUBJECT": "welfare",
	DEATH: "welfare",
	"HEALTH/SAFETY": "welfare",
	"SECURITY CHECK": "welfare",
	MEDICAL: "welfare",
	"MISSING PERSON": "welfare",
	MISCELLANEOUS: "welfare",

	ASSAULT: "people",
	"SEXUAL ASSAULT": "people",
	"SEX OFFENSE": "people",
	"OTHER SEX OFFENSE": "people",
	PORNOGRAPHY: "people",
	THREATS: "people",
	"BOMB THREAT/EXPLOSION": "people",
	HOMICIDE: "people",

	"DEPARTMENT INFO": "other",
	WARRANT: "other",
	"CONTROLLED SUBSTANCE": "other",
	"LIQUOR LAW": "other",
	DRUNKENNESS: "other",
	"PUBLIC INTOX": "other",
	"OBSTRUCT POLICE": "other",
	"ORDINANCE VIOLATION": "other",
	"LITTERING/DUMPING": "other",
	"WEAPONS OFFENSE": "other",
	"ANIMAL CRUELTY": "other",
	PROSTITUTION: "other",
	"MORALS/DECENCY CRIMES": "other",
};

export function groupOf(classification: string): GroupId {
	const key = classification.trim().replace(/\s+/g, " ").toUpperCase();
	if (!Object.hasOwn(CLASSIFICATION_GROUPS, key)) return "other";
	return CLASSIFICATION_GROUPS[key] ?? "other";
}
