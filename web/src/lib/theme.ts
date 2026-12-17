export type Theme = "light" | "dark";

// index.html reads the same key before the first paint, so a stored choice never flashes.
export const THEME_KEY = "theme";

function stored(): Theme | null {
	try {
		const value = localStorage.getItem(THEME_KEY);
		return value === "light" || value === "dark" ? value : null;
	} catch {
		return null;
	}
}

export function currentTheme(): Theme {
	const set = document.documentElement.dataset.theme;
	if (set === "light" || set === "dark") return set;
	const choice = stored();
	if (choice) return choice;
	return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function setTheme(theme: Theme): void {
	document.documentElement.dataset.theme = theme;
	try {
		localStorage.setItem(THEME_KEY, theme);
	} catch {
		// Private browsing can refuse storage; the choice then lasts for this page only.
	}
}
