import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { clearSnapshots, DATA_CHANGED, getSnapshot } from "./snapshots";
import { STATUS_CHANGED } from "./store";

const db = env.DB;

describe("getSnapshot", () => {
	// The status mark uses the database's clock; it has its own test below.
	const stored = () =>
		db
			.prepare("SELECT key, built FROM snapshots WHERE key != ?1 ORDER BY key")
			.bind(STATUS_CHANGED)
			.all<{ key: string; built: string }>();

	it("builds once, then returns the stored document", async () => {
		let builds = 0;
		const build = async () => {
			builds++;
			return { n: builds };
		};
		expect(await getSnapshot(db, "k", build, () => "first")).toEqual({ n: 1 });
		expect(await getSnapshot(db, "k", build, () => "second")).toEqual({ n: 1 });
		expect(builds).toBe(1);
		expect((await stored()).results).toEqual([{ key: "k", built: "first" }]);
	});

	it("stores a null, so a key with nothing to show is built once", async () => {
		let builds = 0;
		const build = async () => {
			builds++;
			return null;
		};
		expect(await getSnapshot(db, "k", build, () => "first")).toBeNull();
		expect(await getSnapshot(db, "k", build, () => "second")).toBeNull();
		expect(builds).toBe(1);
		expect((await stored()).results).toEqual([{ key: "k", built: "first" }]);
	});

	it("keeps the newest build when an older one finishes last, and moves no mark", async () => {
		await clearSnapshots(db, "2026-12-16T14:00:00.000Z");
		const marks = async () =>
			(
				await db
					.prepare("SELECT key, built FROM snapshots WHERE key IN (?1, ?2) ORDER BY key")
					.bind(DATA_CHANGED, STATUS_CHANGED)
					.all()
			).results;
		const before = await marks();
		let release = () => {};
		let building = () => {};
		const started = new Promise<void>((done) => (building = done));
		const slow = getSnapshot(
			db,
			"k",
			() =>
				new Promise<{ n: number }>((done) => {
					release = () => done({ n: 1 });
					building();
				}),
			() => "2026-12-16T14:00:01.000Z",
		);
		await started;
		expect(
			await getSnapshot(
				db,
				"k",
				async () => ({ n: 2 }),
				() => "2026-12-16T14:00:02.000Z",
			),
		).toEqual({ n: 2 });
		release();
		expect(await slow).toEqual({ n: 1 });
		expect(
			await getSnapshot(
				db,
				"k",
				async () => ({ n: 3 }),
				() => "later",
			),
		).toEqual({ n: 2 });
		expect(await marks()).toEqual(before);
	});

	it("clearSnapshots moves the status mark too", async () => {
		await clearSnapshots(db, "cleared");
		const mark = await db
			.prepare("SELECT built FROM snapshots WHERE key = ?1")
			.bind(STATUS_CHANGED)
			.first<{ built: string }>();
		expect(mark?.built).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
	});

	it("clearSnapshots throws every document away", async () => {
		await getSnapshot(
			db,
			"a",
			async () => 1,
			() => "now",
		);
		await getSnapshot(
			db,
			"b",
			async () => 2,
			() => "now",
		);
		await clearSnapshots(db, "cleared");
		expect((await stored()).results).toEqual([{ key: DATA_CHANGED, built: "cleared" }]);
		expect(
			await getSnapshot(
				db,
				"a",
				async () => 3,
				() => "now",
			),
		).toBe(3);
	});

	it("rebuilds a document whose build read the data before an ingest finished", async () => {
		let builds = 0;
		const build = async () => {
			builds++;
			// The ingest finishes while this build is still running.
			if (builds === 1) await clearSnapshots(db, "2026-12-16T14:00:05.000Z");
			return { n: builds };
		};
		const at = (time: string) => () => time;
		expect(await getSnapshot(db, "k", build, at("2026-12-16T14:00:00.000Z"))).toEqual({ n: 1 });
		expect(await getSnapshot(db, "k", build, at("2026-12-16T14:00:10.000Z"))).toEqual({ n: 2 });
		expect(await getSnapshot(db, "k", build, at("2026-12-16T14:00:20.000Z"))).toEqual({ n: 2 });
		expect(builds).toBe(2);
		expect((await stored()).results).toEqual([
			{ key: DATA_CHANGED, built: "2026-12-16T14:00:05.000Z" },
			{ key: "k", built: "2026-12-16T14:00:10.000Z" },
		]);
	});
});
