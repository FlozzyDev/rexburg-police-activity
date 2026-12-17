import type { OverviewResponse } from "../../../src/api/types";
import { Notice } from "../components/Notice";
import { Page } from "../components/Page";
import { useHoldTransition } from "../components/TransitionRouter";
import { useApi } from "../lib/api";
import styles from "./Months.module.css";
import { MonthWall } from "./MonthWall";

export function Months() {
	const overview = useApi<OverviewResponse>("/api/overview");
	useHoldTransition(overview.loading);
	return (
		<Page
			title="Months"
			lead="Every month the department has published, oldest first. Each has a page of its own, written from its numbers."
		>
			{overview.data ? <MonthWall o={overview.data} /> : null}
			{overview.error?.status === 404 ? (
				<Notice kind="empty" title="There are no reports yet." />
			) : overview.error ? (
				<Notice kind="error" title={overview.error.message} />
			) : null}
			{overview.loading ? <div className={styles.reserve} /> : null}
		</Page>
	);
}
