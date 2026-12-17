import type { ReactNode } from "react";
import { useOnField } from "./Band";
import styles from "./Notice.module.css";

type Props = { kind: "empty" | "error"; title: string; children?: ReactNode };

export function Notice({ kind, title, children }: Props) {
	const onField = useOnField();
	return (
		<div className={styles.notice} role={kind === "error" ? "alert" : "status"}>
			<p className={styles.title}>{title}</p>
			{children ? (
				<div className={onField ? `${styles.body} ${styles.onField}` : styles.body}>{children}</div>
			) : null}
		</div>
	);
}
