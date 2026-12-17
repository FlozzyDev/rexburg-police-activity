import type { ReactNode } from "react";
import { useOnField } from "./Band";
import styles from "./Hang.module.css";

type Props = { label: ReactNode; children: ReactNode };

// A label or date hung in the left margin column, in mono, like a ledger. On a phone it sits above.
export function Hang({ label, children }: Props) {
	const onField = useOnField();
	return (
		<div className={styles.hang}>
			<div className={onField ? `${styles.label} ${styles.onField}` : styles.label}>{label}</div>
			<div className={styles.body}>{children}</div>
		</div>
	);
}
