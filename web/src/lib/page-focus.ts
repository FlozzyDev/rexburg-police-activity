// Where focus goes after a change of page, so a keyboard or screen-reader user starts at the top
// of the new page and hears its title once.

const WAIT = 1000;
const POLL = 50;

// The link that has focus, by its address, so the same link can be found again on the way back.
export function linkInFocus(): string | null {
	const active = document.activeElement;
	return active instanceof HTMLAnchorElement ? active.getAttribute("href") : null;
}

function linkTo(href: string): HTMLElement | null {
	return (
		[...document.querySelectorAll<HTMLAnchorElement>("main a")].find(
			(a) => a.getAttribute("href") === href,
		) ?? null
	);
}

// Back to the link the visitor left by (`href`) when the page has it again; otherwise the page's
// h1, made focusable for this alone. A page still arriving is given a second to show either; then
// focus goes to the main column. `current` is false once a newer change has taken over.
export function focusArrival(href: string | null, current: () => boolean): void {
	const deadline = performance.now() + WAIT;
	const attempt = () => {
		if (!current()) return;
		const late = performance.now() >= deadline;
		const link = href ? linkTo(href) : null;
		const heading = document.querySelector<HTMLElement>("main h1");
		const target = link ?? (href && !late ? null : heading);
		if (!target && !late) {
			setTimeout(attempt, POLL);
			return;
		}
		const element = target ?? document.getElementById("main");
		if (!element) return;
		if (element === heading && !heading.hasAttribute("tabindex")) {
			heading.setAttribute("tabindex", "-1");
		}
		element.focus({ preventScroll: true });
	};
	attempt();
}
