import { Link } from "react-router";
import type { ReportRow, Sort } from "../../../src/api/types";
import { type Column, DataTable } from "../components/DataTable";
import { Field } from "../components/Field";
import { pageLinks } from "../lib/explore";
import { type View, viewQuery } from "../lib/filters-url";
import { formatDate, formatNumber } from "../lib/format";
import { groupInfo } from "../lib/groups";
import type { ReportPage } from "../lib/query";
import styles from "./Explore.module.css";

type Props = {
	// `view` is what the controls show; `shown` is the view `data` answers, as the address writes it.
	view: View;
	shown: View;
	data: ReportPage;
	onChange: (next: (now: View) => View) => void;
};

function columns(sort: Sort): Column<ReportRow>[] {
	return [
		{
			key: "date",
			label: "Date",
			sorted: sort === "newest" ? "descending" : "ascending",
			cell: (r) => <span className={styles.date}>{formatDate(r.date)}</span>,
		},
		{
			key: "classification",
			label: "Classification",
			cell: (r) => <Classification row={r} />,
		},
		{
			key: "synopsis",
			label: "Synopsis",
			cell: (r) => <span className={styles.synopsis}>{r.synopsis}</span>,
		},
	];
}

function Classification({ row }: { row: ReportRow }) {
	const group = groupInfo(row.group);
	return (
		<span className={`${styles.keyed} ${styles.classification}`}>
			<span className={styles.mark} style={{ background: group.color }} aria-hidden="true" />
			<span>
				{row.classification || "No classification"}
				<span className={styles.hidden}>, {group.name}</span>
			</span>
		</span>
	);
}

export function ExploreRecords({ view, shown, data, onChange }: Props) {
	const pageCount = Math.max(1, Math.ceil(data.total / data.pageSize));
	const first = (data.page - 1) * data.pageSize + 1;
	const last = first + data.records.length - 1;
	const href = (page: number) => ({ search: viewQuery({ ...shown, page }) });
	const links = pageLinks(data.page, pageCount);
	const order = shown.sort === "newest" ? "newest first" : "oldest first";
	const caption = `Reports ${formatNumber(first)} to ${formatNumber(last)} of ${formatNumber(data.total)}, ${order}. Each synopsis is shown as the department published it.`;

	return (
		<section className={styles.records} aria-labelledby="explore-records">
			<div className={styles.recordsHead}>
				<h2 id="explore-records">The reports</h2>
				<Field label="Order">
					{(control) => (
						<select
							{...control}
							value={view.sort}
							onChange={(e) =>
								onChange((now) => ({ ...now, sort: e.target.value as Sort, page: 1 }))
							}
						>
							<option value="newest">Newest first</option>
							<option value="oldest">Oldest first</option>
						</select>
					)}
				</Field>
			</div>
			{data.records.length === 0 ? (
				<p className={styles.note}>
					There are no reports on page {formatNumber(data.page)}.{" "}
					<Link to={href(1)}>Go to the first page</Link>.
				</p>
			) : (
				// Below 40rem the stylesheet lays each row out as a block: a table of long text cannot fit a phone.
				<div className={styles.reportTable}>
					<DataTable
						caption={caption}
						columns={columns(shown.sort)}
						rows={data.records}
						rowKey={(r) => r.id}
					/>
				</div>
			)}
			{pageCount > 1 ? (
				<nav aria-label="Pages of reports" className={styles.pager}>
					{data.page > 1 ? <Link to={href(data.page - 1)}>Previous</Link> : null}
					<ol>
						{links.map((p, i) =>
							p === "gap" ? (
								<li key={`after-${links[i - 1]}`} aria-hidden="true">
									…
								</li>
							) : (
								<li key={p}>
									<Link
										to={href(p)}
										aria-current={p === data.page ? "page" : undefined}
										aria-label={`Page ${formatNumber(p)}`}
									>
										{formatNumber(p)}
									</Link>
								</li>
							),
						)}
					</ol>
					{data.page < pageCount ? <Link to={href(data.page + 1)}>Next</Link> : null}
				</nav>
			) : null}
		</section>
	);
}
