import { useMemo, useState } from "react";
import type { MetaResponse, ReportRow } from "../../../src/api/types";
import { Button } from "../components/Button";
import { Notice } from "../components/Notice";
import type { ApiState } from "../lib/api";
import { downloadFiles, formatSize, KINDS } from "../lib/data-page";
import { cachedReports, loadReports } from "../lib/dataset";
import { type FileKind, saveReports } from "../lib/download";
import { formatNumber } from "../lib/format";
import { publishedYears } from "../lib/periods";
import styles from "./DataDownloads.module.css";

// The time stamped into a JSON file is always this long, so a size worked out with it is exact.
const STAMP = "2026-01-01T00:00:00.000Z";

export function DataDownloads({ state }: { state: ApiState<MetaResponse> }) {
	if (state.error) {
		return (
			<Notice kind="error" title="The record count could not be loaded.">
				{state.error.message}
			</Notice>
		);
	}
	if (!state.data) return <div className={styles.reserve} aria-hidden="true" />;
	if (state.data.total === 0) return <Notice kind="empty" title="There are no records yet." />;
	return <Ledger meta={state.data} />;
}

// The years another page (or an earlier download) already brought into the browser.
function loadedYears(years: readonly string[]): Map<string, ReportRow[]> {
	const out = new Map<string, ReportRow[]>();
	for (const year of years) {
		const cached = cachedReports([year]);
		if (cached)
			out.set(
				year,
				cached.map((p) => p.report),
			);
	}
	return out;
}

// One ledger line per file. Nothing is downloaded until a file is asked for; a line shows its
// sizes once its years are in the browser.
function Ledger({ meta }: { meta: MetaResponse }) {
	const years = useMemo(() => publishedYears(meta.months), [meta.months]);
	const [busy, setBusy] = useState<string | null>(null);
	const [failure, setFailure] = useState<string | null>(null);
	const [saved, setSaved] = useState(0);
	// biome-ignore lint/correctness/useExhaustiveDependencies: `saved` marks new years in the cache.
	const files = useMemo(() => {
		if (!meta.firstDate || !meta.lastDate) return [];
		const range = { first: meta.firstDate, last: meta.lastDate };
		return downloadFiles(meta.months, range, loadedYears(years), STAMP);
	}, [meta, years, saved]);

	const save = async (id: string, name: string, kind: FileKind) => {
		setBusy(`${id}-${kind}`);
		setFailure(null);
		try {
			saveReports(name, kind, await loadReports(id === "all" ? years : [id]));
		} catch (cause) {
			setFailure(cause instanceof Error ? cause.message : "The records could not be loaded.");
		} finally {
			setBusy(null);
			setSaved((n) => n + 1);
		}
	};

	return (
		<div className={styles.downloads}>
			<ul className={styles.ledger} aria-label="Files to download">
				{files.map((file) => {
					const title = file.id === "all" ? "Every report" : file.id;
					return (
						<li
							key={file.id}
							className={file.id === "all" ? `${styles.line} ${styles.all}` : styles.line}
						>
							<span className={styles.title}>{title}</span>
							<span className={styles.rows}>
								{formatNumber(file.rows)} {file.rows === 1 ? "record" : "records"}
							</span>
							{KINDS.map((kind) => (
								<span key={kind} className={styles.file}>
									<Button
										onClick={() => save(file.id, file.name(kind), kind)}
										disabled={busy !== null}
										aria-label={`${title} as ${kind.toUpperCase()}`}
									>
										{kind.toUpperCase()}
									</Button>
									<span className={styles.size}>
										{file.sizes ? formatSize(file.sizes[kind]) : "size shown once made"}
									</span>
								</span>
							))}
						</li>
					);
				})}
			</ul>
			<p role="status" className={styles.status}>
				{busy ? "Making the file…" : ""}
			</p>
			{failure ? (
				<Notice kind="error" title="The file could not be made.">
					<p>{failure}</p>
					<p>Check the connection and choose the file again.</p>
				</Notice>
			) : null}
		</div>
	);
}
