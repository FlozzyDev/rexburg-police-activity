import { Link } from "react-router";
import { Page } from "../components/Page";

export function NotFound() {
	return (
		<Page
			title="Page not found"
			lead={
				<>
					There is no page at this address. The <Link to="/">overview</Link> is a good place to
					start.
				</>
			}
		/>
	);
}
