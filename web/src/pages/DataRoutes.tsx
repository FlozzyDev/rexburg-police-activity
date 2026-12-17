import { useState } from "react";
import type { MetaResponse } from "../../../src/api/types";
import { Button } from "../components/Button";
import { byteLength, excerpt, formatSize } from "../lib/data-page";
import { formatNumber } from "../lib/format";
import styles from "./DataRoutes.module.css";

type Route = {
	route: string;
	what: string;
	cached: boolean;
	// The address the example asks for, from what the data holds; null until that is known.
	example: (meta: MetaResponse | null) => string | null;
	// Said on the button when the example is a large download.
	weight?: (meta: MetaResponse) => string;
};

const latest = (m: MetaResponse | null) => m?.months.at(-1)?.month ?? null;

// The whole latest year comes back, so the button says how much before it is pressed.
function yearWeight(m: MetaResponse): string {
	const year = latest(m)?.slice(0, 4) ?? "";
	const count = m.months.filter((x) => x.month.startsWith(year)).reduce((n, x) => n + x.count, 0);
	return `downloads all ${formatNumber(count)} reports of ${year}`;
}

// As docs/api.md states them.
export const ROUTES: readonly Route[] = [
	{
		route: "/api/data/:year",
		what: "Every record of one year, by month. Carries an ETag: send it back as If-None-Match and an unchanged year answers 304 with no body.",
		cached: true,
		example: (m) => (latest(m) ? `/api/data/${latest(m)?.slice(0, 4)}` : null),
		weight: yearWeight,
	},
	{
		route: "/api/meta",
		what: "Date range, groups, classifications and months held, and when the source was last checked",
		cached: true,
		example: () => "/api/meta",
	},
	{
		route: "/api/overview",
		what: "The figures on the overview page",
		cached: true,
		example: () => "/api/overview",
	},
	{
		route: "/api/months/:month",
		what: "One month in review",
		cached: true,
		example: (m) => (latest(m) ? `/api/months/${latest(m)}` : null),
	},
	{
		route: "/api/status",
		what: "The source files and when they were last read",
		cached: false,
		example: () => "/api/status",
	},
	{
		route: "/api/health",
		what: "The record and month counts and the last run",
		cached: false,
		example: () => "/api/health",
	},
];

const LINES = 12;

export function DataRoutes({ meta }: { meta: MetaResponse | null }) {
	return (
		<div className={styles.routes}>
			<ul className={styles.list} aria-label="API routes">
				{ROUTES.map((r) => (
					<RouteEntry
						key={r.route}
						route={r}
						path={r.example(meta)}
						weight={meta && r.weight ? r.weight(meta) : null}
					/>
				))}
			</ul>
			<div className={styles.limits}>
				<h3 className={styles.limitsTitle}>Limits</h3>
				<ul>
					<li>
						About 120 requests a minute to the API from one address (one IPv6 /64 counts as one).
						Past that the answer is 429, with Retry-After: 60 and a message to try again in a
						minute.
					</li>
					<li>A query string of at most 2,000 characters. Query strings are otherwise ignored.</li>
					<li>
						Answers marked "kept 5 min" may be kept for five minutes, so a new report can take that
						long to appear. The status and health routes are not kept.
					</li>
				</ul>
			</div>
		</div>
	);
}

type Example =
	| { state: "loading" }
	| { state: "shown"; status: number; bytes: number; text: string; more: number }
	| { state: "failed"; message: string };

function RouteEntry({
	route,
	path,
	weight,
}: {
	route: Route;
	path: string | null;
	weight: string | null;
}) {
	const [example, setExample] = useState<Example | null>(null);
	const id = `example-${route.route.replace(/[^a-z]+/g, "-")}`;

	const show = async () => {
		if (!path) return;
		setExample({ state: "loading" });
		try {
			const response = await fetch(path, { headers: { accept: "application/json" } });
			const body = await response.text();
			setExample({
				state: "shown",
				status: response.status,
				bytes: byteLength(body),
				...excerpt(body, LINES),
			});
		} catch {
			setExample({ state: "failed", message: "The example could not be reached." });
		}
	};

	return (
		<li className={styles.entry}>
			<p className={styles.route}>
				<span className={styles.method}>GET</span> {route.route}
				{route.cached ? <span className={styles.kept}>kept 5 min</span> : null}
			</p>
			<p className={styles.what}>{route.what}</p>
			{path ? (
				<div className={styles.actions}>
					<Button
						onClick={example ? () => setExample(null) : show}
						aria-expanded={example !== null}
						aria-controls={id}
					>
						{example ? "Hide example" : weight ? `Show example (${weight})` : "Show example"}
					</Button>
					<a className={styles.path} href={path}>
						{path}
					</a>
				</div>
			) : null}
			<div id={id} aria-live="polite">
				{example?.state === "loading" ? <p className={styles.meta}>Asking {path}…</p> : null}
				{example?.state === "failed" ? <p className={styles.meta}>{example.message}</p> : null}
				{example?.state === "shown" ? (
					<figure className={styles.example}>
						<figcaption className={styles.meta}>
							Status {example.status} · {formatSize(example.bytes)} of JSON
							{example.more > 0
								? ` · first ${LINES} lines of ${formatNumber(LINES + example.more)}`
								: ""}
						</figcaption>
						<pre className={styles.code}>
							{example.text}
							{example.more > 0 ? "\n…" : ""}
						</pre>
					</figure>
				) : null}
			</div>
		</li>
	);
}
