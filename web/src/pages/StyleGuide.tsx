import { type CSSProperties, useEffect, useState } from "react";
import { Band } from "../components/Band";
import { DataTable } from "../components/DataTable";
import { Cell, Grid } from "../components/Grid";
import { Hang } from "../components/Hang";
import { Page } from "../components/Page";
import { Rule } from "../components/Rule";
import { Section } from "../components/Section";
import { UNOFFICIAL } from "../components/Shell";
import { LedgerDemo } from "../ledger/LedgerDemo";
import { GROUPS } from "../lib/groups";
import styles from "./StyleGuide.module.css";
import { StyleGuideCharts } from "./StyleGuideCharts";
import { StyleGuideParts, ThemePair } from "./StyleGuideParts";

const FACES = [
	{ token: "--font-display", name: "Big Shoulders Display, 700 to 900", sample: "Reports in 2026" },
	{
		token: "--font-text",
		name: "Newsreader, 400 and 600",
		sample: "Built from the daily reports.",
	},
	{ token: "--font-mono", name: "IBM Plex Mono, 400 and 500", sample: "2026-12-05  TRAFFIC STOP" },
];

const SCALE: { token: string; rem: string; face: "display" | "text" | "mono"; sample: string }[] = [
	{ token: "--text-mega", rem: "14 (5 on a phone)", face: "display", sample: "9,067" },
	{ token: "--text-display", rem: "6 (3 on a phone)", face: "display", sample: "Traffic" },
	{ token: "--text-title", rem: "4 (2.5 on a phone)", face: "display", sample: "November 2026" },
	{ token: "--text-section", rem: "2.5 (1.75 on a phone)", face: "display", sample: "Day by day" },
	{ token: "--text-lead", rem: "1.5 (1.25 on a phone)", face: "text", sample: "A lead sentence." },
	{ token: "--text-body", rem: "1.125", face: "text", sample: "Running text and synopses." },
	{ token: "--text-mono", rem: "0.875", face: "mono", sample: "1,184 PUBLIC SERVICE" },
	{ token: "--text-small", rem: "0.75", face: "mono", sample: "LABELS, AXES AND NOTES" },
];

const INKS = [
	{ token: "--color-page", role: "Page (paper)" },
	{ token: "--color-surface", role: "Surface" },
	{ token: "--color-ink", role: "Ink" },
	{ token: "--color-ink-secondary", role: "Secondary ink" },
	{ token: "--color-rule", role: "Rule" },
	{ token: "--color-grid", role: "Gridline" },
];

const SPACES = ["0.25", "0.5", "0.75", "1", "1.5", "2", "3", "4", "6", "9"];

type Motion = { token: string; use: string };
const MOTION: Motion[] = [
	{ token: "--ease-enter", use: "Everything that arrives" },
	{ token: "--ease-exit", use: "Everything that leaves" },
	{ token: "--duration-hover", use: "Hover; other series dim to 35%" },
	{ token: "--duration-out", use: "Page change, the old page" },
	{ token: "--duration-in", use: "Page change, the new page" },
	{ token: "--duration-filter", use: "A chart moving to new figures" },
	{ token: "--duration-rule", use: "Rules draw across, headlines wipe" },
	{ token: "--stagger-line", use: "Between the lines of a headline's wipe" },
	{ token: "--duration-bar", use: "Bars grow in" },
	{ token: "--stagger-bar", use: "Between one bar and the next" },
	{ token: "--stagger-unit", use: "Between one unit square and the next" },
	{ token: "--duration-count", use: "A hero figure counts up" },
	{ token: "--duration-line", use: "A line draws in" },
	{ token: "--duration-marks", use: "Report marks change layout" },
	{ token: "--duration-reduced", use: "The only motion under reduced motion" },
];

// A token's value as the page has it, so the table cannot drift from tokens.css.
function TokenValue({ token }: { token: string }) {
	const [value, setValue] = useState("");
	useEffect(() => {
		setValue(getComputedStyle(document.documentElement).getPropertyValue(token).trim());
	}, [token]);
	return <code>{value}</code>;
}

const FACE_VAR = {
	display: "var(--font-display)",
	text: "var(--font-text)",
	mono: "var(--font-mono)",
};

function Swatches() {
	return (
		<ul className={styles.swatches}>
			{INKS.map((c) => (
				<li key={c.token}>
					<span className={styles.swatch} style={{ background: `var(${c.token})` }} />
					<span className={styles.meta}>{c.role}</span>
					<code className={styles.meta}>{c.token}</code>
				</li>
			))}
		</ul>
	);
}

function Fields() {
	return (
		<ul className={styles.fields}>
			{GROUPS.map((g) => (
				<li
					key={g.id}
					className={styles.field}
					style={
						{
							"--field": `var(--field-${g.id})`,
							"--on-field": `var(--on-field-${g.id})`,
						} as CSSProperties
					}
				>
					<span className={styles.fieldName}>{g.name}</span>
					<span className={styles.fieldMark} aria-hidden="true">
						<span style={{ background: `var(--data-${g.id})` }} />
					</span>
					<code className={styles.fieldCode}>
						--field-{g.id} · --data-{g.id}
					</code>
				</li>
			))}
		</ul>
	);
}

export function StyleGuide() {
	return (
		<Page
			title="Style guide"
			lead="Every token, primitive, component and chart the site is built from, in the order of web/DESIGN.md. Black is the accent; color belongs to the seven groups."
		>
			<Section heading="Type" note="Three faces, all served from this site. Nothing else.">
				<div className={styles.stack}>
					{FACES.map((f) => (
						<Hang key={f.token} label={f.token}>
							<p className={styles.face} style={{ fontFamily: `var(${f.token})` }}>
								{f.sample}
							</p>
							<p className={styles.meta}>{f.name}</p>
						</Hang>
					))}
				</div>
				<div className={styles.stack}>
					{SCALE.map((s) => (
						<Hang
							key={s.token}
							label={
								<>
									{s.token}
									<br />
									{s.rem} rem
								</>
							}
						>
							<p
								className={s.face === "display" ? styles.sampleDisplay : styles.sample}
								style={{ fontSize: `var(${s.token})`, fontFamily: FACE_VAR[s.face] }}
							>
								{s.sample}
							</p>
						</Hang>
					))}
				</div>
			</Section>

			<Section
				heading="Color"
				note="Warm paper and near-black ink. The dark theme is designed, not inverted."
			>
				<ThemePair>
					<Swatches />
				</ThemePair>
			</Section>

			<Section
				heading="Groups and fields"
				note="Each group owns one color on every page. A mark carries it beside text; a field wears it full width, with the text color decided once per field. In the dark theme fields step darker in their own hue."
			>
				<ThemePair>
					<Fields />
				</ThemePair>
				<Band tone="service" halftone>
					<div className={styles.bandStack}>
						<p className={styles.bandKicker}>A field, with the halftone</p>
						<p className={styles.bandFigure}>1,849</p>
						<p className={styles.bandText}>
							Service and assistance: checks, help to other agencies and the public.
						</p>
					</div>
				</Band>
			</Section>

			<Section
				heading="Rules, space and grid"
				note="Rules carry the structure: 4px above a headline, 2px between sections, 1px inside tables. Twelve columns, margins of 1.5 to 4 rem."
			>
				<div className={styles.rules}>
					{([4, 2, 1] as const).map((w) => (
						<div key={w} className={styles.ruleRow}>
							<span className={styles.meta}>{w}px</span>
							<Rule weight={w} draw />
						</div>
					))}
				</div>
				<ul className={styles.spaces}>
					{SPACES.map((rem, i) => (
						<li key={rem}>
							<code className={styles.meta}>--space-{i + 1}</code>
							<span className={styles.step} style={{ width: `var(--space-${i + 1})` }} />
							<span className={styles.meta}>{rem} rem</span>
						</li>
					))}
				</ul>
				<Grid>
					{Array.from({ length: 12 }, (_, i) => (
						<Cell key={`one-${String(i)}`} span={1}>
							<span className={styles.column}>{i + 1}</span>
						</Cell>
					))}
					<Cell span={8}>
						<span className={styles.column}>8 columns</span>
					</Cell>
					<Cell span={4}>
						<span className={styles.column}>4</span>
					</Cell>
					<Cell span={6} start={4}>
						<span className={styles.column}>6 from the 4th</span>
					</Cell>
				</Grid>
			</Section>

			<Section
				heading="Motion"
				note="CSS and the Web Animations API, once per page. Under reduced motion nothing draws, counts or wipes."
			>
				<DataTable<Motion>
					caption="Motion tokens"
					columns={[
						{ key: "token", label: "Token", cell: (m) => m.token },
						{ key: "value", label: "Value", cell: (m) => <TokenValue token={m.token} /> },
						{ key: "use", label: "Used for", cell: (m) => m.use },
					]}
					rows={MOTION}
					rowKey={(m) => m.token}
				/>
			</Section>

			<StyleGuideParts />
			<StyleGuideCharts />
			<LedgerDemo />

			<Section heading="Words" note="Plain and neutral. Every page carries this line.">
				<p className={styles.prose}>{UNOFFICIAL}</p>
			</Section>
		</Page>
	);
}
