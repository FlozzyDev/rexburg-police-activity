import { Component, type ReactNode } from "react";
import { Button } from "./Button";
import { Notice } from "./Notice";

type Props = {
	page: string;
	// Asks for the page's code again; without it "Try again" reloads the whole site.
	onRetry?: () => void;
	children: ReactNode;
};
type State = { page: string; failed: boolean };

// A page whose code could not be fetched (a dropped connection, or a deploy that replaced its
// chunk) shows a notice instead of an empty main column. Moving to another page tries again.
export class PageBoundary extends Component<Props, State> {
	state: State = { page: this.props.page, failed: false };

	static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
		return props.page === state.page ? null : { page: props.page, failed: false };
	}

	static getDerivedStateFromError(): Partial<State> {
		return { failed: true };
	}

	retry = () => {
		if (!this.props.onRetry) {
			window.location.reload();
			return;
		}
		this.props.onRetry();
		this.setState({ failed: false });
	};

	render() {
		if (!this.state.failed) return this.props.children;
		return (
			<Notice kind="error" title="This page could not be loaded.">
				<p>Check the connection and try again.</p>
				<Button onClick={this.retry}>Try again</Button>
			</Notice>
		);
	}
}
