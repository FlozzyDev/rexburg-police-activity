import path from "node:path";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const root = import.meta.dirname;
const migrations = await readD1Migrations(path.join(root, "migrations"));

export default defineConfig({
	test: {
		projects: [
			{
				test: {
					name: "node",
					environment: "node",
					include: ["src/ingest/**/*.test.ts", "scripts/**/*.test.ts"],
				},
			},
			{
				plugins: [
					cloudflareTest({
						wrangler: { configPath: path.join(root, "wrangler.jsonc") },
						remoteBindings: false,
						miniflare: { bindings: { TEST_MIGRATIONS: migrations } },
					}),
				],
				test: {
					name: "workers",
					include: [
						"src/api/**/*.test.ts",
						"src/db/**/*.test.ts",
						"src/pipeline/**/*.test.ts",
						"src/worker*.test.ts",
					],
					setupFiles: ["./test/apply-migrations.ts"],
				},
			},
			{
				plugins: [react()],
				test: {
					name: "web",
					environment: "jsdom",
					include: ["web/src/**/*.test.{ts,tsx}"],
				},
			},
		],
	},
});
