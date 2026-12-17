import type { ReactNode } from "react";
import { Link } from "react-router";
import { buttonClass } from "./Button";

type Props = { to: string; primary?: boolean; download?: boolean; children: ReactNode };

// A link that looks like a button. A download is a plain link so the browser fetches the file.
export function LinkButton({ to, primary, download, children }: Props) {
	if (download) {
		return (
			<a href={to} download className={buttonClass(primary)}>
				{children}
			</a>
		);
	}
	return (
		<Link to={to} className={buttonClass(primary)}>
			{children}
		</Link>
	);
}
