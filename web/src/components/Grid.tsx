import type { CSSProperties, ReactNode } from "react";
import styles from "./Grid.module.css";

// The twelve columns. On a phone every cell runs the full width; from a tablet up a cell takes
// `span` columns from `start` (or the next free place).
export function Grid({ children }: { children: ReactNode }) {
	return <div className={styles.grid}>{children}</div>;
}

type CellProps = { span: number; start?: number; children: ReactNode };

export function Cell({ span, start, children }: CellProps) {
	const place = { "--span": span, "--start": start ?? "auto" } as CSSProperties;
	return (
		<div className={styles.cell} style={place}>
			{children}
		</div>
	);
}
