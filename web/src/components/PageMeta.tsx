import { useEffect } from "react";

export const SITE = "Rexburg Police Activity";
export const SITE_DESCRIPTION =
	"Unofficial site built from the daily activity reports the Rexburg Police Department publishes.";

// "November 2026 – Rexburg Police Activity"; the site's own name alone for the home page.
export function pageTitle(title: string): string {
	return title === SITE ? SITE : `${title} – ${SITE}`;
}

// The document's title and description for the page shown. The description in index.html is
// replaced in place, so the head never holds two.
export function PageMeta({ title, description }: { title: string; description?: string }) {
	const content = description ?? SITE_DESCRIPTION;
	useEffect(() => {
		document.querySelector('meta[name="description"]')?.setAttribute("content", content);
	}, [content]);
	return <title>{pageTitle(title)}</title>;
}
