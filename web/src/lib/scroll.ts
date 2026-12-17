// The page's own smooth scrolling is for anchors the visitor follows, not for putting a page back.
export function scrollToY(y: number): void {
	window.scrollTo({ top: y, left: 0, behavior: "instant" });
}

export function canReach(y: number): boolean {
	return document.documentElement.scrollHeight - window.innerHeight >= y - 1;
}

const RESTORE_LIMIT = 3000;
const VISITOR = ["wheel", "touchstart", "keydown", "pointerdown"] as const;

// Puts the page back at `y`. A page whose data is still arriving is not yet tall enough, so it
// tries again as the page grows, until it gets there, the visitor scrolls, or three seconds pass.
export function restoreScroll(y: number): () => void {
	scrollToY(y);
	if (Math.abs(window.scrollY - y) < 1 || typeof ResizeObserver === "undefined") return () => {};
	const observer = new ResizeObserver(() => {
		scrollToY(y);
		if (Math.abs(window.scrollY - y) < 1) stop();
	});
	const timer = setTimeout(() => stop(), RESTORE_LIMIT);
	function stop() {
		observer.disconnect();
		clearTimeout(timer);
		for (const name of VISITOR) window.removeEventListener(name, stop);
	}
	observer.observe(document.body);
	for (const name of VISITOR) window.addEventListener(name, stop, { passive: true });
	return stop;
}
