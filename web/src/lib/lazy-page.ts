import { type ComponentType, createElement } from "react";

export type LazyPage = {
	// The page, once its code is in.
	loaded: () => ComponentType | null;
	// Why the code did not arrive, until retry() forgets it.
	failure: () => unknown;
	// Asks for the page's code, once: while it is on its way, or after it failed, every caller is
	// handed the same attempt, so the page's boundary shows a failure once instead of asking again.
	load: () => Promise<ComponentType>;
	retry: () => void;
};

// React.lazy, except that the code can be asked for before the page is shown, and a page whose
// code is in renders straight away. React.lazy suspends once even then, which would put an empty
// fallback into the picture a view transition takes of the new page.
export function lazyPage(importPage: () => Promise<ComponentType>): LazyPage {
	let loaded: ComponentType | null = null;
	let failure: unknown = null;
	let loading: Promise<ComponentType> | null = null;
	return {
		loaded: () => loaded,
		failure: () => failure,
		load: () => {
			loading ??= importPage().then(
				(page) => {
					loaded = page;
					return page;
				},
				(error: unknown) => {
					failure = error ?? new Error("The page's code could not be loaded.");
					throw failure;
				},
			);
			return loading;
		},
		retry: () => {
			if (loaded) return;
			loading = null;
			failure = null;
		},
	};
}

// Shows a lazy page: suspends while its code is on its way, and hands a failure to the nearest
// error boundary.
export function LazyView({ page }: { page: LazyPage }) {
	const Page = page.loaded();
	if (Page) return createElement(Page);
	if (page.failure()) throw page.failure();
	const waiting = page.load();
	waiting.catch(() => undefined);
	throw waiting;
}
