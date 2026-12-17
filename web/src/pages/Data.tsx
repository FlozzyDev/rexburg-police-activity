import { Link } from "react-router";
import type { MetaResponse, StatusResponse } from "../../../src/api/types";
import { Hang } from "../components/Hang";
import { Page } from "../components/Page";
import { Section } from "../components/Section";
import { useApi } from "../lib/api";
import { statusSentences } from "../lib/data-page";
import { formatDate } from "../lib/format";
import { SOURCE_PAGE } from "../lib/sources";
import styles from "./Data.module.css";
import { DataCoverage } from "./DataCoverage";
import { DataDownloads } from "./DataDownloads";
import { DataRoutes } from "./DataRoutes";

const COLUMNS = [
	{ name: "date", meaning: "The date of the report, YYYY-MM-DD, as the department lists it." },
	{
		name: "classification",
		meaning: "The department's own classification, in capitals as published. It can be empty.",
	},
	{
		name: "group",
		meaning:
			"This site's plain-language group: service, traffic, property, disturbances, welfare, people or other.",
	},
	{
		name: "synopsis",
		meaning:
			"The department's synopsis as published, with runs of spaces made one. It can be empty.",
	},
	{
		name: "id",
		meaning:
			"An id this site gives the record, made from its date, classification and synopsis, with a counter for identical rows. It is not the department's.",
	},
];

export function Data() {
	const meta = useApi<MetaResponse>("/api/meta");
	const status = useApi<StatusResponse>("/api/status");
	return (
		<Page
			title="Open data"
			description="Download the daily activity reports the Rexburg Police Department publishes as CSV or JSON, or read them through a free API."
			lead="Download the records as CSV or JSON, or read them through the API. Both are free, need no key and only read."
		>
			<Section
				heading="Downloads"
				note="Your browser makes each file from the yearly records, oldest first. A year is downloaded only when you ask for a file; once it is in the browser its files show their sizes."
			>
				<DataDownloads state={meta} />
			</Section>

			<Section heading="The columns" note="Each record has the same five fields, in CSV and JSON.">
				<div className={styles.ledger}>
					{COLUMNS.map((c) => (
						<Hang key={c.name} label={c.name}>
							<p>{c.meaning}</p>
						</Hang>
					))}
				</div>
			</Section>

			<Section
				heading="The API"
				note="Every route answers a GET with JSON. There is no search on the server: this site downloads a year of records at a time and filters them in the browser."
			>
				<DataRoutes meta={meta.data} />
			</Section>

			<Section
				heading="Source files"
				note="Every file the department has published that this site has read, on one line of time. Each links to the file on the department's site."
			>
				<DataCoverage meta={meta} status={status} />
				<div className={styles.prose} role="status">
					{status.data ? (
						statusSentences(status.data).map((s) => <p key={s}>{s}</p>)
					) : status.loading ? (
						<p>Looking up the last check…</p>
					) : null}
				</div>
			</Section>

			<Section heading="License and citing">
				<div className={styles.prose}>
					<p>
						The reports are the Rexburg Police Department's, published on its{" "}
						<a href={SOURCE_PAGE}>police activity summary page</a>. This site adds only the group
						and the id. Its own code is under the MIT License.
					</p>
					<p>When you use the data, name the department as the source, for example:</p>
					<p className={styles.cite}>
						Rexburg Police Department, daily activity reports
						{meta.data?.firstDate && meta.data.lastDate
							? `, ${formatDate(meta.data.firstDate)} to ${formatDate(meta.data.lastDate)}`
							: ""}
						. Read through Rexburg Police Activity, an unofficial site.
					</p>
					<p>
						To download only some records, choose them in <Link to="/explore">Explore</Link>: its
						downloads hold the reports the view shows.
					</p>
				</div>
			</Section>
		</Page>
	);
}
