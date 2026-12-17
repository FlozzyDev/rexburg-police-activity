import { type ReactNode, useState } from "react";
import type { ClassificationCount } from "../../../src/api/types";
import type { GroupId } from "../../../src/ingest/groups";
import { Band } from "../components/Band";
import { BigFigure } from "../components/BigFigure";
import { Button } from "../components/Button";
import { Chip } from "../components/Chip";
import { type Column, DataTable } from "../components/DataTable";
import { Field } from "../components/Field";
import { Figure } from "../components/Figure";
import { Hang } from "../components/Hang";
import { Headline } from "../components/Headline";
import { LinkButton } from "../components/LinkButton";
import { Notice } from "../components/Notice";
import { Section } from "../components/Section";
import { ShellStrip } from "../components/Shell";
import { SkipLink } from "../components/SkipLink";
import { Stamp } from "../components/Stamp";
import { ThemeToggle } from "../components/ThemeToggle";
import { formatDate, formatNumber, formatPercent } from "../lib/format";
import { GROUPS, groupInfo } from "../lib/groups";
import styles from "./StyleGuide.module.css";

// The same content twice, side by side: the light theme and the dark one, whatever the toggle says.
export function ThemePair({ children }: { children: ReactNode }) {
	return (
		<div className={styles.pair}>
			<div className={styles.panel} data-theme="light">
				<p className={styles.meta}>Light</p>
				{children}
			</div>
			<div className={styles.panel} data-theme="dark">
				<p className={styles.meta}>Dark</p>
				{children}
			</div>
		</div>
	);
}

const TOP: ClassificationCount[] = [
	{ classification: "PUBLIC SERVICE", group: "service", count: 1184 },
	{ classification: "TRAFFIC STOP", group: "traffic", count: 412 },
	{ classification: "AGENCY ASSIST", group: "service", count: 389 },
	{ classification: "THEFT", group: "property", count: 301 },
	{ classification: "FAMILY DISTURBANCE", group: "disturbances", count: 158 },
	{ classification: "WELFARE CHECK", group: "welfare", count: 97 },
];
const TOP_TOTAL = 4041;

const COLUMNS: Column<ClassificationCount>[] = [
	{
		key: "classification",
		label: "Classification and group",
		cell: (r) => (
			<>
				{r.classification}
				<span className={styles.keyed}>
					<span className={styles.mark} style={{ background: `var(--data-${r.group})` }} />
					{groupInfo(r.group).name}
				</span>
			</>
		),
	},
	{
		key: "count",
		label: "Reports",
		numeric: true,
		sorted: "descending",
		cell: (r) => formatNumber(r.count),
	},
	{ key: "share", label: "Share", numeric: true, cell: (r) => formatPercent(r.count / TOP_TOTAL) },
];

type Entry = { date: string; classification: string; synopsis: string };
const ENTRIES: Entry[] = [
	{
		date: "2026-11-19",
		classification: "TRAFFIC ACCIDENT",
		synopsis: "Two vehicles, minor damage, no injuries. Report taken.",
	},
	{
		date: "2026-11-19",
		classification: "LOST PROPERTY",
		synopsis: "Wallet turned in at the front desk and returned to its owner.",
	},
	{ date: "2026-11-20", classification: "PUBLIC SERVICE", synopsis: "Vehicle unlock." },
];

const ENTRY_COLUMNS: Column<Entry>[] = [
	{ key: "date", label: "Date", cell: (e) => e.date },
	{ key: "classification", label: "Classification", cell: (e) => e.classification },
	{ key: "synopsis", label: "Synopsis", cell: (e) => e.synopsis },
];

function Controls() {
	const [chosen, setChosen] = useState<Set<GroupId>>(new Set(["service", "traffic"]));
	const toggle = (id: GroupId) =>
		setChosen((now) => {
			const next = new Set(now);
			if (next.has(id)) next.delete(id);
			else next.add(id);
			return next;
		});
	return (
		<>
			<div className={styles.row}>
				<Button primary>Apply filters</Button>
				<Button>Clear</Button>
				<Button disabled>Previous page</Button>
				<LinkButton to="/api/data/2026" download>
					Download 2026 as JSON
				</LinkButton>
				<LinkButton to="/explore">Explore the reports</LinkButton>
			</div>
			<div className={styles.row}>
				{GROUPS.map((g) => (
					<Chip key={g.id} group={g.id} pressed={chosen.has(g.id)} onToggle={() => toggle(g.id)}>
						{g.name}
					</Chip>
				))}
			</div>
			<div className={styles.row}>
				<Field label="From">
					{(control) => <input {...control} type="date" defaultValue="2026-01-01" />}
				</Field>
				<Field label="To">
					{(control) => <input {...control} type="date" defaultValue="2026-12-15" />}
				</Field>
				<Field label="Classification">
					{(control) => (
						<select {...control} defaultValue="THEFT">
							{TOP.map((r) => (
								<option key={r.classification}>{r.classification}</option>
							))}
						</select>
					)}
				</Field>
				<Field label="Words in the synopsis" hint="Matches whole words, such as “bicycle”.">
					{(control) => <input {...control} type="search" placeholder="bicycle" />}
				</Field>
			</div>
		</>
	);
}

export function StyleGuideParts() {
	return (
		<>
			<ShellStrip>This month so far · 142 reports through 15 December</ShellStrip>

			<Section
				heading="Primitives"
				note="Headline, figure, hung label, stamp and band: the pieces every page is set from."
			>
				<Headline level={3} size="display" wipe>
					Every report is one mark
				</Headline>
				<Headline level={3} size="title">
					What changed in November
				</Headline>
				<div className={styles.figures}>
					<BigFigure value={4041} size="mega" label="reports in 2026, through 15 December" />
					<Figure value={142} label="reports this month so far" />
				</div>
				<div className={styles.stack}>
					{ENTRIES.map((e) => (
						<Hang key={e.synopsis} label={<Stamp>{e.date}</Stamp>}>
							<p className={styles.entryClass}>{e.classification}</p>
							<p className={styles.prose}>{e.synopsis}</p>
						</Hang>
					))}
				</div>
				<Band tone="surface">
					<Hang label={formatDate("2026-11-30")}>
						<p className={styles.prose}>
							A surface band runs past the page margins to both edges. It holds a set column, a
							figure hung in the margin, or a ledger.
						</p>
					</Hang>
				</Band>
			</Section>

			<Section
				heading="Ledgers"
				note="No box: a heavy rule over the columns, fine rules between entries, mono dates and figures."
			>
				<DataTable
					caption="Most frequent classifications in 2026, through 15 December"
					columns={COLUMNS}
					rows={TOP}
					rowKey={(r) => r.classification}
				/>
				<DataTable
					caption="Reports, 19 to 20 November 2026"
					columns={ENTRY_COLUMNS}
					rows={ENTRIES}
					rowKey={(e) => e.synopsis}
				/>
			</Section>

			<Section heading="Controls" note="Square, mono, upper case. Selected controls are ink.">
				<Controls />
				<div className={styles.row}>
					<ThemeToggle />
				</div>
			</Section>

			<Section heading="Both themes" note="The controls and notices again, in each theme.">
				<ThemePair>
					<div className={styles.row}>
						<Button primary>Apply filters</Button>
						<Button>Clear</Button>
						<Chip group="traffic" pressed onToggle={() => undefined}>
							Traffic
						</Chip>
						<Chip group="welfare" pressed={false} onToggle={() => undefined}>
							Welfare and health
						</Chip>
					</div>
					<Notice kind="empty" title="No reports match these filters.">
						Try a wider date range or fewer classifications.
					</Notice>
				</ThemePair>
			</Section>

			<Section heading="Notices" note="A heavy rule at the left, for no data and for errors.">
				<Notice kind="empty" title="No reports match these filters.">
					Try a wider date range or fewer classifications.
				</Notice>
				<Notice kind="error" title="The reports could not be loaded.">
					The data could not be reached. Check the connection and try again.
				</Notice>
			</Section>

			<Section
				heading="Skip link and strip"
				note="The skip link is the first thing on every page for keyboard users. The strip under the header holds one line; this page puts one there."
			>
				<div className={styles.skipDemo}>
					<SkipLink target="main" />
					<span className={styles.meta}>Tab to the link before this line to show it.</span>
				</div>
			</Section>
		</>
	);
}
