import { useEffect, useState } from "react";
import { flushSync } from "react-dom";

// True while the page is being printed: a printed page cannot hover or toggle, so a chart gives
// its place to the table. The change is flushed before the browser lays out the printed page.
export function usePrinting(): boolean {
	const [printing, setPrinting] = useState(false);
	useEffect(() => {
		const set = (value: boolean) => () => flushSync(() => setPrinting(value));
		const before = set(true);
		const after = set(false);
		window.addEventListener("beforeprint", before);
		window.addEventListener("afterprint", after);
		return () => {
			window.removeEventListener("beforeprint", before);
			window.removeEventListener("afterprint", after);
		};
	}, []);
	return printing;
}
