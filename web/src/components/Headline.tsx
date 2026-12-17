import { Fragment } from "react";
import { DURATION, EASE_ENTER, useEntrance } from "../lib/motion";
import styles from "./Headline.module.css";

type Props = {
	level: 1 | 2 | 3;
	size: "display" | "title" | "section";
	// Wipes in line by line, once, the first time it comes into view.
	wipe?: boolean;
	id?: string;
	children: string;
};

// The lines a set of words falls on, by where each word starts on the page.
export function lineIndexes(tops: readonly number[]): number[] {
	let line = -1;
	let last = Number.NEGATIVE_INFINITY;
	return tops.map((top) => {
		if (top > last + 1) {
			line += 1;
			last = top;
		}
		return line;
	});
}

function wipeIn(heading: HTMLElement) {
	const words = [...heading.querySelectorAll<HTMLElement>("[data-word]")];
	const lines = lineIndexes(words.map((w) => w.offsetTop));
	words.forEach((word, i) => {
		word.animate([{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }], {
			duration: DURATION.rule,
			delay: (lines[i] ?? 0) * DURATION.staggerLine,
			easing: EASE_ENTER,
			fill: "backwards",
		});
	});
}

// An upper-case headline in the display face. The words are whole in the page from the start;
// the wipe only uncovers them.
export function Headline({ level, size, wipe, id, children }: Props) {
	const ref = useEntrance<HTMLHeadingElement>((heading) => {
		if (wipe) wipeIn(heading);
	});
	const Tag = `h${level}` as const;
	const words = children.split(/\s+/).filter(Boolean);
	return (
		<Tag ref={ref} id={id} className={`${styles.headline} ${styles[size]}`}>
			{wipe
				? words.map((word, i) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: a headline may repeat a word.
						<Fragment key={i}>
							{i > 0 ? " " : null}
							<span data-word="" className={styles.word}>
								{word}
							</span>
						</Fragment>
					))
				: children}
		</Tag>
	);
}
