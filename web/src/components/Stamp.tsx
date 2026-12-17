import type { ReactNode } from "react";
import styles from "./Stamp.module.css";

// A date or label set like a rubber stamp in the margin of a ledger.
export function Stamp({ children }: { children: ReactNode }) {
	return <span className={styles.stamp}>{children}</span>;
}
