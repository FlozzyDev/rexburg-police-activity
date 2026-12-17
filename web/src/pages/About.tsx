import { type ReactNode, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import type { MetaResponse } from "../../../src/api/types";
import { BigFigure } from "../components/BigFigure";
import { Headline } from "../components/Headline";
import { PageMeta } from "../components/PageMeta";
import { Rule } from "../components/Rule";
import { UNOFFICIAL } from "../components/Shell";
import { currentSection, dateSpan } from "../lib/about";
import { type ApiState, useApi } from "../lib/api";
import { formatNumber } from "../lib/format";
import { METHOD } from "../lib/glossary";
import { SOURCE_PAGE } from "../lib/sources";
import styles from "./About.module.css";
import { AboutGroups } from "./AboutGroups";
import { AboutPath } from "./AboutPath";

const SECTIONS = [
	{ id: "what", title: "What this site is" },
	{ id: "source", title: "Where the reports come from" },
	{ id: "path", title: "From PDF to page" },
	{ id: "report", title: "What a report is and is not" },
	{ id: "unpublished", title: "The unpublished year" },
	{ id: "groups", title: "The seven groups" },
	{ id: "summaries", title: "How the summaries were written" },
	{ id: "corrections", title: "Corrections and contact" },
	{ id: "official", title: "Not an official site" },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

const titleOf = (id: SectionId) => SECTIONS.find((s) => s.id === id)?.title ?? id;

export function About() {
	const meta = useApi<MetaResponse>("/api/meta");
	const active = useActiveSection();
	const span = meta.data ? dateSpan(meta.data) : null;

	return (
		<article className={styles.page}>
			<PageMeta
				title="About this site"
				description="How this unofficial site reads the daily activity reports the Rexburg Police Department publishes, and what the reports cannot tell you."
			/>
			<header className={styles.head}>
				<Rule weight={4} draw />
				<Headline level={1} size="title" wipe>
					About this site
				</Headline>
				<p className={styles.lead}>
					Where the reports come from, how they are read, and what they cannot tell you.
				</p>
			</header>

			<div className={styles.layout}>
				<nav aria-label="On this page" className={styles.index}>
					<p className={styles.indexTitle}>On this page</p>
					<ol>
						{SECTIONS.map((s) => (
							<li key={s.id}>
								<a href={`#${s.id}`} aria-current={active === s.id ? "location" : undefined}>
									{s.title}
								</a>
							</li>
						))}
					</ol>
				</nav>

				<div className={styles.body}>
					<Part
						id="what"
						figure={
							<Figure state={meta}>
								{(m) => <BigFigure size="display" value={m.total} label="reports held here" />}
							</Figure>
						}
					>
						<p>
							An unofficial site built from the daily activity reports the Rexburg Police Department
							publishes. It sets them out by month, by kind and over time, and adds no report the
							department has not published.
						</p>
					</Part>

					<Part
						id="source"
						figure={
							<Figure state={meta}>
								{() =>
									span ? <BigFigure size="display" value={span.value} label={span.label} /> : null
								}
							</Figure>
						}
					>
						<p>
							The department publishes a daily activity report: one row for each report an officer
							made, with its date, the department's classification and a short synopsis. The reports
							are on the department's <a href={SOURCE_PAGE}>police activity summary page</a>, each
							file covering a month or a year.
						</p>
						<p>
							This site checks that page once a week. When a new or changed file appears, it reads
							the file and adds its reports here. Nothing is added that the department has not
							published.
						</p>
					</Part>

					<Part id="path" wide>
						<AboutPath />
					</Part>

					<Part id="report">
						<ul>
							<li>
								One row is one report, not one crime. Many reports are help given, checks made or
								questions answered.
							</li>
							<li>The reports give no time of day, no address and no outcome.</li>
							<li>
								The classifications are the department's own. The seven groups are this site's: a
								plain-language way of sorting the classifications, set out below.
							</li>
							<li>
								The department sometimes publishes a row that only says it duplicates another case
								or should be deleted. This site sets those rows aside
								{meta.data ? ` (${formatNumber(meta.data.setAside)} so far)` : ""} and counts every
								other row as published.
							</li>
						</ul>
					</Part>

					<Part id="unpublished">
						<div className={styles.unpublished}>
							<svg className={styles.hatchStrip} aria-hidden="true">
								<defs>
									<pattern
										id="about-hatch"
										className={styles.hatch}
										width={6}
										height={6}
										patternUnits="userSpaceOnUse"
										patternTransform="rotate(45)"
									>
										<line x1={0} y1={0} x2={0} y2={6} />
									</pattern>
								</defs>
								<rect width="100%" height="100%" fill="url(#about-hatch)" />
							</svg>
							<p className={styles.hatchLabel} aria-hidden="true">
								2025 · not published
							</p>
							<p>
								The 2025 reports have not been published. The link labeled 2025 opens a 2026 file,
								so this site has 2024 and 2026 only.
							</p>
						</div>
					</Part>

					<Part
						id="groups"
						below={<AboutGroups state={meta} />}
						figure={
							<Figure state={meta}>
								{(m) => (
									<BigFigure
										size="display"
										value={m.classifications.length}
										label="classifications, in seven groups"
									/>
								)}
							</Figure>
						}
					>
						<p>
							Each group holds some of the department's classifications, most frequent first. A
							larger name has more reports. Each links to what it usually means in the{" "}
							<Link to="/guide">Field guide</Link>.
						</p>
					</Part>

					<Part id="summaries">
						<p>{METHOD}</p>
					</Part>

					<Part id="corrections">
						<p>
							If something here is wrong, or a line reads differently from the department's report,
							write to <a href="mailto:halebitdev@gmail.com">halebitdev@gmail.com</a>. Corrections
							are made against the published reports.
						</p>
					</Part>

					<Part id="official">
						<p>{UNOFFICIAL}</p>
						<p>
							The reports can be downloaded or read through the API on the{" "}
							<Link to="/data">Data page</Link>.
						</p>
					</Part>
				</div>
			</div>
		</article>
	);
}

type PartProps = {
	id: SectionId;
	// A pull figure in the margin column beside the text.
	figure?: ReactNode;
	// The text runs past the reading measure.
	wide?: boolean;
	// Full width under the text and figure.
	below?: ReactNode;
	children: ReactNode;
};

function Part({ id, figure, wide, below, children }: PartProps) {
	return (
		<section id={id} className={styles.part} aria-labelledby={`${id}-title`}>
			<Rule weight={2} />
			<Headline level={2} size="section" id={`${id}-title`}>
				{titleOf(id)}
			</Headline>
			<div className={figure ? styles.withFigure : undefined}>
				<div className={wide ? styles.wide : styles.prose}>{children}</div>
				{figure ? <aside className={styles.figure}>{figure}</aside> : null}
			</div>
			{below}
		</section>
	);
}

// A pull figure once meta is in; the same space held while it loads, nothing when it fails.
function Figure({
	state,
	children,
}: {
	state: ApiState<MetaResponse>;
	children: (meta: MetaResponse) => ReactNode;
}) {
	if (state.data) return children(state.data);
	return state.loading ? <div className={styles.figureReserve} /> : null;
}

const VISITOR = ["wheel", "touchstart", "keydown", "pointerdown"] as const;

const isSection = (id: string): id is SectionId => SECTIONS.some((s) => s.id === id);

// The section being read, by where the sections' tops are against a line a third down the window.
// A section the address names (an index link, a shared link) is marked instead, until the visitor
// scrolls: the last sections are too short to reach that line.
function useActiveSection(): SectionId {
	const [active, setActive] = useState<SectionId>(SECTIONS[0].id);
	const { hash } = useLocation();
	const pinned = useRef<SectionId | null>(null);

	useEffect(() => {
		const name = decodeURIComponent(hash.slice(1));
		if (!isSection(name)) return;
		// The page arrives after the address does, so the browser cannot find the anchor on its own.
		document.getElementById(name)?.scrollIntoView({ behavior: "instant" });
		pinned.current = name;
		setActive(name);
	}, [hash]);

	useEffect(() => {
		let frame = 0;
		const measure = () => {
			frame = 0;
			if (pinned.current) return;
			const tops = SECTIONS.map(
				(s) => document.getElementById(s.id)?.getBoundingClientRect().top ?? Infinity,
			);
			setActive(SECTIONS[currentSection(tops, window.innerHeight / 3)]?.id ?? SECTIONS[0].id);
		};
		const schedule = () => {
			if (!frame) frame = requestAnimationFrame(measure);
		};
		// An index link changes the hash in place, without a new location from the router.
		const followed = () => {
			const name = decodeURIComponent(window.location.hash.slice(1));
			if (!isSection(name)) return;
			pinned.current = name;
			setActive(name);
		};
		const release = () => {
			pinned.current = null;
		};
		measure();
		window.addEventListener("scroll", schedule, { passive: true });
		window.addEventListener("resize", schedule);
		window.addEventListener("hashchange", followed);
		for (const name of VISITOR) window.addEventListener(name, release, { passive: true });
		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener("scroll", schedule);
			window.removeEventListener("resize", schedule);
			window.removeEventListener("hashchange", followed);
			for (const name of VISITOR) window.removeEventListener(name, release);
		};
	}, []);
	return active;
}
