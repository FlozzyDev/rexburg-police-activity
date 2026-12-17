import { useEffect, useState } from "react";

export type ApiErrorKind = "network" | "http" | "invalid";

export class ApiError extends Error {
	readonly kind: ApiErrorKind;
	readonly status: number | null;

	constructor(kind: ApiErrorKind, message: string, status: number | null = null) {
		super(message);
		this.name = "ApiError";
		this.kind = kind;
		this.status = status;
	}
}

async function readBody(response: Response): Promise<unknown> {
	try {
		return await response.json();
	} catch {
		return undefined;
	}
}

// The API answers an error with `{ error: "plain message" }`; that message is shown as is.
export async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
	let response: Response;
	try {
		response = await fetch(path, { signal, headers: { accept: "application/json" } });
	} catch (cause) {
		if (signal?.aborted) throw cause;
		throw new ApiError(
			"network",
			"The data could not be reached. Check the connection and try again.",
		);
	}
	const body = await readBody(response);
	if (!response.ok) {
		const message =
			typeof body === "object" && body !== null && "error" in body && typeof body.error === "string"
				? body.error
				: `The request failed (${response.status}).`;
		throw new ApiError("http", message, response.status);
	}
	if (body === undefined) {
		throw new ApiError(
			"invalid",
			"The data came back in a form the site cannot read.",
			response.status,
		);
	}
	return body as T;
}

// `data` is the last answer that arrived and `path` the request it answers. With `keep`, both
// stay while a newer request runs, with `loading` set, so a page can dim them instead of going
// blank and describe them by what was asked; without it they clear. A request is cancelled when
// the path changes.
export type ApiState<T> = {
	data: T | null;
	path: string | null;
	error: ApiError | null;
	loading: boolean;
};

const LOADING = { data: null, path: null, error: null, loading: true };

export function useApi<T>(path: string, { keep = false } = {}): ApiState<T> {
	const [state, setState] = useState<ApiState<T>>(LOADING);

	useEffect(() => {
		const controller = new AbortController();
		setState((now) => (keep ? { ...now, loading: true } : LOADING));
		getJson<T>(path, controller.signal).then(
			(data) => {
				if (!controller.signal.aborted) setState({ data, path, error: null, loading: false });
			},
			(error: unknown) => {
				if (controller.signal.aborted) return;
				const apiError =
					error instanceof ApiError
						? error
						: new ApiError("network", "The data could not be loaded.");
				setState({ data: null, path, error: apiError, loading: false });
			},
		);
		return () => controller.abort();
	}, [path, keep]);

	return state;
}
