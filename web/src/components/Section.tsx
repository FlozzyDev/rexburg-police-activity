import { type ReactNode, useId } from "react";
import { Headline } from "./Headline";
import { Rule } from "./Rule";
import styles from "./Section.module.css";

type Props = { heading: string; note?: ReactNode; children?: ReactNode };

export function Section({ heading, note, children }: Props) {
	const id = useId();
	return (
		<section className={styles.section} aria-labelledby={id}>
			<Rule weight={2} draw />
			<header className={styles.head}>
				<Headline level={2} size="section" id={id}>
					{heading}
				</Headline>
				{note ? <p className={styles.note}>{note}</p> : null}
			</header>
			{children}
		</section>
	);
}
