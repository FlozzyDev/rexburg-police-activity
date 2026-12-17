import { type ReactNode, useId } from "react";
import styles from "./Field.module.css";

type ControlProps = { id: string; "aria-describedby"?: string };

type Props = { label: string; hint?: string; children: (control: ControlProps) => ReactNode };

// The control is rendered by the caller with the ids that tie it to its label and hint.
export function Field({ label, hint, children }: Props) {
	const id = useId();
	const hintId = `${id}-hint`;
	return (
		<div className={styles.field}>
			<label htmlFor={id} className={styles.label}>
				{label}
			</label>
			{children(hint ? { id, "aria-describedby": hintId } : { id })}
			{hint ? (
				<span id={hintId} className={styles.hint}>
					{hint}
				</span>
			) : null}
		</div>
	);
}
