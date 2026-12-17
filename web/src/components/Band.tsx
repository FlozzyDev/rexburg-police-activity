import { type CSSProperties, createContext, type ReactNode, useContext } from "react";
import type { GroupId } from "../../../src/ingest/groups";
import styles from "./Band.module.css";

type Props = {
	// Plain is the page, surface the lighter paper, a group id that group's field.
	tone: "plain" | "surface" | GroupId;
	// A halftone strip beside the text (below it on a phone), never under it.
	halftone?: boolean;
	children: ReactNode;
};

const OnField = createContext(false);

// True inside a group's field. Secondary ink is never used there: what would wear it takes the
// field's own text colour instead.
export function useOnField(): boolean {
	return useContext(OnField);
}

// A full-bleed band: it runs past the page margins to both edges of the window.
export function Band({ tone, halftone, children }: Props) {
	const field = tone !== "plain" && tone !== "surface";
	const colours =
		tone === "plain"
			? undefined
			: tone === "surface"
				? ({ "--band": "var(--color-surface)", "--band-ink": "var(--color-ink)" } as CSSProperties)
				: ({
						"--band": `var(--field-${tone})`,
						"--band-ink": `var(--on-field-${tone})`,
					} as CSSProperties);
	return (
		<div
			className={halftone ? `${styles.band} ${styles.textured}` : styles.band}
			style={colours}
			data-tone={tone}
		>
			<div className={styles.inner}>
				<OnField.Provider value={field}>{children}</OnField.Provider>
			</div>
			{halftone ? (
				<div className={`${styles.texture} halftone`} aria-hidden="true" data-halftone="" />
			) : null}
		</div>
	);
}
