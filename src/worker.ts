import { Hono } from "hono";
import { rateLimit, readOnly, securityHeaders } from "./api/protect";
import { api, PAGE_URL } from "./api/routes";
import { getMeta, getStatus } from "./db/snapshots";
import { latestRuns } from "./db/store";
import type { Env } from "./env";
import type { ReportLink } from "./ingest/discover";
import { checkForNew, withUserAgent } from "./pipeline/check";
import { consume } from "./pipeline/consume";
import { aiConverter } from "./pipeline/convert";

const app = new Hono<{ Bindings: Env }>();
const now = () => new Date().toISOString();

app.use("*", securityHeaders);
app.use("*", readOnly);
app.use("/api/*", rateLimit);

app.get("/api/health", async (c) => {
	const [meta, runs] = await Promise.all([getMeta(c.env.DB, now), latestRuns(c.env.DB, 1)]);
	return c.json({
		ok: true,
		records: meta.total,
		months: meta.months.length,
		lastRun: runs[0] ?? null,
	});
});

app.get("/api/status", async (c) => c.json(await getStatus(c.env.DB)));

app.route("/api", api);
app.all("/api/*", (c) => c.json({ error: "There is no such address." }, 404));
app.onError((error, c) => {
	console.error(error);
	return c.json({ error: "Something went wrong." }, 500);
});

export default {
	fetch: app.fetch,
	async scheduled(_controller, env) {
		await checkForNew(
			{
				db: env.DB,
				fetch: (input, init) => fetch(input, init),
				now,
				enqueue: async (source) => {
					await env.INGEST.send(source);
				},
			},
			PAGE_URL,
		);
	},
	async queue(batch, env) {
		const deps = {
			db: env.DB,
			bucket: env.REPORTS,
			convert: aiConverter(env.AI),
			fetch: withUserAgent((input, init) => fetch(input, init)),
			now,
		};
		for (const message of batch.messages) await consume(deps, message);
	},
} satisfies ExportedHandler<Env, ReportLink>;
