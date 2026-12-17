import { type ReactNode, useId } from "react";
import styles from "./DataTable.module.css";

export type Column<Row> = {
	key: string;
	label: string;
	cell: (row: Row) => ReactNode;
	numeric?: boolean;
	sorted?: "ascending" | "descending";
};

type Props<Row> = {
	caption: ReactNode;
	columns: Column<Row>[];
	rows: Row[];
	rowKey: (row: Row) => string;
};

export function DataTable<Row>({ caption, columns, rows, rowKey }: Props<Row>) {
	const id = useId();
	return (
		// The caption sits outside the scrolling box so it stays readable on a phone.
		<div className={styles.box}>
			<p id={id} className={styles.caption}>
				{caption}
			</p>
			{/* biome-ignore lint/a11y/noNoninteractiveTabindex: the box scrolls sideways, so it takes focus to be scrollable by keyboard. */}
			{/* biome-ignore lint/a11y/useSemanticElements: the scrolling box is a named region for keyboard users, not a section of the document. */}
			<div className={styles.scroll} role="region" aria-labelledby={id} tabIndex={0}>
				{/* Explicit roles keep the table a table where a stylesheet changes its display (the phone layout in Explore). */}
				{/* biome-ignore lint/a11y/noRedundantRoles: Safari and Firefox drop the implicit roles once display changes. */}
				<table className={styles.table} role="table">
					{/* biome-ignore lint/a11y/noRedundantRoles: as above. */}
					<thead role="rowgroup">
						{/* biome-ignore lint/a11y/noRedundantRoles: as above. */}
						<tr role="row">
							{columns.map((column) => (
								<th
									key={column.key}
									// biome-ignore lint/a11y/noRedundantRoles: as above.
									role="columnheader"
									scope="col"
									aria-sort={column.sorted}
									className={column.numeric ? styles.numeric : undefined}
								>
									{column.label}
									{column.sorted ? (
										<span className={styles.sort} aria-hidden="true">
											{column.sorted === "descending" ? " ↓" : " ↑"}
										</span>
									) : null}
								</th>
							))}
						</tr>
					</thead>
					{/* biome-ignore lint/a11y/noRedundantRoles: as above. */}
					<tbody role="rowgroup">
						{rows.map((row) => (
							// biome-ignore lint/a11y/noRedundantRoles: as above.
							<tr key={rowKey(row)} role="row">
								{columns.map((column) => (
									<td
										key={column.key}
										// biome-ignore lint/a11y/noRedundantRoles: as above.
										role="cell"
										className={column.numeric ? styles.numeric : undefined}
									>
										{column.cell(row)}
									</td>
								))}
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</div>
	);
}
