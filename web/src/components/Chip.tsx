import type { ReactNode } from "react";
import type { GroupId } from "../../../src/ingest/groups";
import styles from "./Chip.module.css";

type Props = {
	pressed: boolean;
	onToggle: () => void;
	group?: GroupId;
	children: ReactNode;
};

// A toggle for one filter value. A group's colour is carried by a mark beside the text, never the text.
export function Chip({ pressed, onToggle, group, children }: Props) {
	return (
		<button type="button" className={styles.chip} aria-pressed={pressed} onClick={onToggle}>
			{group ? (
				<span
					className={styles.mark}
					style={{ background: `var(--data-${group})` }}
					aria-hidden="true"
				/>
			) : null}
			{children}
		</button>
	);
}
