import { type ReactNode, Suspense } from "react";
import { Route, Routes, useLocation } from "react-router";
import styles from "./App.module.css";
import { PageBoundary } from "./components/PageBoundary";
import { Shell } from "./components/Shell";
import { TransitionRouter } from "./components/TransitionRouter";
import { type LazyPage, LazyView, lazyPage } from "./lib/lazy-page";
import { NotFound } from "./pages/NotFound";

// Each page is its own chunk, so a page loads only what it uses: the marks come with the Overview
// and the style guide, never with About or Data.
const PAGES = {
	"": lazyPage(() => import("./pages/Overview").then((m) => m.Overview)),
	explore: lazyPage(() => import("./pages/Explore").then((m) => m.Explore)),
	guide: lazyPage(() => import("./pages/Guide").then((m) => m.Guide)),
	months: lazyPage(() => import("./pages/Months").then((m) => m.Months)),
	data: lazyPage(() => import("./pages/Data").then((m) => m.Data)),
	about: lazyPage(() => import("./pages/About").then((m) => m.About)),
	styleguide: lazyPage(() => import("./pages/StyleGuide").then((m) => m.StyleGuide)),
};
const MONTH = lazyPage(() => import("./pages/Month").then((m) => m.Month));

// The chunk a path shows, so a page change can wait for it; null for an address with no page.
function pageAt(pathname: string): LazyPage | null {
	const [, first = "", second] = pathname.split("/");
	if (first === "months" && second) return MONTH;
	return Object.hasOwn(PAGES, first) && !second ? PAGES[first as keyof typeof PAGES] : null;
}

// Going to a page whose code failed before asks for it again.
function preload(pathname: string): Promise<unknown> | null {
	const page = pageAt(pathname);
	if (!page || page.loaded()) return null;
	page.retry();
	return page.load();
}

// A page whose chunk is still on its way holds the screen; one that fails to arrive says so.
export function Loaded({ page }: { page: LazyPage }) {
	const { pathname } = useLocation();
	return (
		<PageBoundary page={pathname} onRetry={page.retry}>
			<Suspense fallback={<div className={styles.loading} />}>
				<LazyView page={page} />
			</Suspense>
		</PageBoundary>
	);
}

const at = (page: LazyPage): ReactNode => <Loaded page={page} />;

export function App() {
	return (
		<TransitionRouter preload={preload}>
			<Routes>
				<Route element={<Shell />}>
					<Route index element={at(PAGES[""])} />
					<Route path="explore" element={at(PAGES.explore)} />
					<Route path="guide" element={at(PAGES.guide)} />
					<Route path="months" element={at(PAGES.months)} />
					<Route path="months/:month" element={at(MONTH)} />
					<Route path="data" element={at(PAGES.data)} />
					<Route path="about" element={at(PAGES.about)} />
					<Route path="styleguide" element={at(PAGES.styleguide)} />
					<Route path="*" element={<NotFound />} />
				</Route>
			</Routes>
		</TransitionRouter>
	);
}
