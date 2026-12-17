import { DURATION, EASE_ENTER, useEntrance } from "../lib/motion";
import styles from "./Rule.module.css";

type Props = { weight: 4 | 2 | 1; draw?: boolean };

const WEIGHTS = { 4: styles.heavy, 2: styles.section, 1: styles.fine };

// 4px above a page's headline, 2px between sections, 1px inside tables. With `draw` it is drawn
// across once, from the left, the first time it comes into view.
export function Rule({ weight, draw }: Props) {
	const ref = useEntrance<HTMLHRElement>((rule) => {
		if (!draw) return;
		rule.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], {
			duration: DURATION.rule,
			easing: EASE_ENTER,
		});
	});
	return <hr ref={ref} className={`${styles.rule} ${WEIGHTS[weight]}`} />;
}
