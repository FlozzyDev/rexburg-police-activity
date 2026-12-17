export type Env = {
	DB: D1Database;
	REPORTS: R2Bucket;
	AI: Ai;
	INGEST: Queue;
	API_LIMIT: RateLimit;
};
