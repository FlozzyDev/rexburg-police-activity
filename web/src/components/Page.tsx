import type { ReactNode } from "react";
import { Headline } from "./Headline";
import styles from "./Page.module.css";
import { PageMeta } from "./PageMeta";
import { Rule } from "./Rule";

type Props = { title: string; description?: string; lead?: ReactNode; children?: ReactNode };

export function Page({ title, description, lead, children }: Props) {
	return (
		<article className={styles.page}>
			<PageMeta title={title} description={description} />
			<header className={styles.head}>
				<Rule weight={4} draw />
				<Headline level={1} size="title" wipe>
					{title}
				</Headline>
				{lead ? <p className={styles.lead}>{lead}</p> : null}
			</header>
			{children}
		</article>
	);
}
