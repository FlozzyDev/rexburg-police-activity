import type { MiddlewareHandler } from "hono";
import type { Env } from "../env";

export const MAX_QUERY_STRING = 2000;
const ALLOWED_METHODS = "GET, HEAD";

// The inline theme snippet in web/index.html, which sets the colour scheme before the page paints.
// Static files get these headers from web/public/_headers; a test keeps that file equal to this.
const THEME_SCRIPT = "'sha256-CwgmlHLlW3jIQV+5ZiC3Ssd1X+sU0+H8aAsadrCSQj0='";

export const SECURITY_HEADERS: Record<string, string> = {
	"Content-Security-Policy": [
		"default-src 'self'",
		`script-src 'self' ${THEME_SCRIPT}`,
		"style-src 'self'",
		"font-src 'self'",
		"img-src 'self'",
		"connect-src 'self'",
		"object-src 'none'",
		"base-uri 'self'",
		"form-action 'self'",
		"frame-ancestors 'none'",
	].join("; "),
	"X-Content-Type-Options": "nosniff",
	"Referrer-Policy": "strict-origin-when-cross-origin",
	"Permissions-Policy": "camera=(), microphone=(), geolocation=()",
	"X-Frame-Options": "DENY",
	"Cross-Origin-Opener-Policy": "same-origin",
};

type App = { Bindings: Env };

// Runs first on every request: nothing but GET and HEAD, and no long query string, reaches a route.
export const readOnly: MiddlewareHandler<App> = async (c, next) => {
	if (c.req.method !== "GET" && c.req.method !== "HEAD")
		return c.json({ error: "This site is read-only. Use GET." }, 405, {
			Allow: ALLOWED_METHODS,
		});
	if (new URL(c.req.url).search.length > MAX_QUERY_STRING)
		return c.json({ error: `A query string can be at most ${MAX_QUERY_STRING} characters.` }, 414);
	await next();
};

// Only /api/* reaches the Worker. A fetched or cached response can have immutable headers, so it is
// copied first.
export const securityHeaders: MiddlewareHandler<App> = async (c, next) => {
	await next();
	const res = new Response(c.res.body, c.res);
	for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.headers.set(name, value);
	res.headers.delete("Set-Cookie");
	res.headers.set("Access-Control-Allow-Origin", "*");
	c.res = res;
};

const NO_ADDRESS = "no-address";
const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
const GROUP = /^[0-9a-f]{1,4}$/;

// The eight groups of an IPv6 address, or null when it does not parse. An IPv4 tail (as in
// ::ffff:203.0.113.7) counts as two groups.
function ipv6Groups(address: string): string[] | null {
	const halves = address.split("::");
	if (halves.length > 2) return null;
	const split = (half: string | undefined) => (half ? half.split(":") : []);
	const left = split(halves[0]);
	const right = split(halves[1]);
	const last = (right.length > 0 ? right : left).at(-1);
	const tail = last !== undefined && IPV4.test(last) ? 1 : 0;
	const given = left.length + right.length + tail;
	if (halves.length === 2 ? given > 7 : given !== 8) return null;
	const groups = [...left, ...Array(8 - given).fill("0"), ...right];
	const plain = tail ? groups.slice(0, -1) : groups;
	return plain.every((g) => GROUP.test(g)) ? groups : null;
}

// One caller per IPv4 address, or per IPv6 /64 (the first four groups), since one IPv6 network
// is usually given a whole /64. An IPv4-mapped address is its IPv4 address. Anything that does
// not parse, and a request with no address (never from the edge), share one key.
export function callerKey(address: string | undefined): string {
	if (address === undefined) return NO_ADDRESS;
	const text = address.trim().toLowerCase();
	if (IPV4.test(text)) return text;
	const groups = ipv6Groups(text);
	if (groups === null) return NO_ADDRESS;
	const mapped = groups.slice(0, 5).every((g) => /^0+$/.test(g)) && groups[5] === "ffff";
	const v4 = groups.at(-1) ?? "";
	if (mapped && IPV4.test(v4)) return v4;
	return `${groups
		.slice(0, 4)
		.map((g) => g.replace(/^0+(?=.)/, ""))
		.join(":")}::/64`;
}

export const rateLimit: MiddlewareHandler<App> = async (c, next) => {
	const { success } = await c.env.API_LIMIT.limit({
		key: callerKey(c.req.header("CF-Connecting-IP")),
	});
	if (!success)
		return c.json({ error: "Too many requests from this address. Try again in a minute." }, 429, {
			"Retry-After": "60",
		});
	await next();
};
