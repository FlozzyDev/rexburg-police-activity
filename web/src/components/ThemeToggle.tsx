import { useState } from "react";
import { currentTheme, setTheme, type Theme } from "../lib/theme";
import styles from "./ThemeToggle.module.css";

export function ThemeToggle() {
	const [theme, setState] = useState<Theme>(currentTheme);
	const dark = theme === "dark";

	function toggle() {
		const next: Theme = dark ? "light" : "dark";
		setTheme(next);
		setState(next);
	}

	return (
		<button type="button" className={styles.toggle} aria-pressed={dark} onClick={toggle}>
			<span className={styles.box} aria-hidden="true" />
			Dark theme
		</button>
	);
}
