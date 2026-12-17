import {
	createContext,
	type ReactNode,
	useContext,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { createPortal } from "react-dom";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import type { MetaResponse } from "../../../src/api/types";
import { useApi } from "../lib/api";
import { formatDate } from "../lib/format";
import { NAV } from "../lib/nav";
import styles from "./Shell.module.css";
import { SkipLink } from "./SkipLink";
import { ThemeToggle } from "./ThemeToggle";

export const UNOFFICIAL =
	"Unofficial. Built from reports the Rexburg Police Department publishes. Not affiliated with the City of Rexburg.";

const StripTarget = createContext<HTMLElement | null>(null);

// Puts a line in the mono strip under the header ("this month so far"). Outside the Shell it
// renders nothing.
export function ShellStrip({ children }: { children: ReactNode }) {
	const target = useContext(StripTarget);
	return target ? createPortal(children, target) : null;
}

export function Shell() {
	const meta = useApi<MetaResponse>("/api/meta");
	const updated = meta.data?.lastUpdated;
	const [strip, setStrip] = useState<HTMLElement | null>(null);
	const nav = useRef<HTMLUListElement>(null);
	const { pathname } = useLocation();

	// On a phone the links run in one row that scrolls sideways; the current page's link is
	// brought into that row's view, without moving the page itself.
	// biome-ignore lint/correctness/useExhaustiveDependencies: a new page has a new current link.
	useLayoutEffect(() => {
		const row = nav.current;
		const current = row?.querySelector<HTMLElement>('[aria-current="page"]');
		if (!row || !current) return;
		const left = current.offsetLeft - row.offsetLeft;
		if (left < row.scrollLeft || left + current.offsetWidth > row.scrollLeft + row.clientWidth)
			row.scrollLeft = left - row.clientWidth / 2 + current.offsetWidth / 2;
	}, [pathname]);

	return (
		<StripTarget.Provider value={strip}>
			<SkipLink target="main" />
			<header className={styles.header} data-site-header="">
				<div className={styles.bar}>
					<Link to="/" className={styles.name}>
						<span>Rexburg</span> <span>Police Activity</span>
					</Link>
					<nav aria-label="Main" className={styles.nav}>
						<ul ref={nav}>
							{NAV.map((item) => (
								<li key={item.to}>
									<NavLink to={item.to} end={item.to === "/"}>
										{item.label}
									</NavLink>
								</li>
							))}
						</ul>
					</nav>
					<ThemeToggle />
				</div>
				<div ref={setStrip} className={styles.strip} />
			</header>
			<main id="main" tabIndex={-1} className={styles.main}>
				<Outlet />
			</main>
			<footer className={styles.footer}>
				<p className={styles.mark} aria-hidden="true">
					Rexburg Police Activity
				</p>
				<div className={styles.notes}>
					<p>{UNOFFICIAL}</p>
					{updated ? <p>Last updated {formatDate(updated.slice(0, 10))}.</p> : null}
				</div>
			</footer>
		</StripTarget.Provider>
	);
}
