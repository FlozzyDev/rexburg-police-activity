DROP TRIGGER records_fts_insert;
DROP TRIGGER records_fts_delete;
DROP TRIGGER records_fts_update;
DROP TABLE records_fts;

-- The live reads beside the stored documents each find one row through these.
CREATE INDEX ingest_runs_last_check ON ingest_runs (started) WHERE file_url IS NULL;
CREATE INDEX ingest_runs_last_ingest ON ingest_runs (finished)
	WHERE file_url IS NOT NULL AND outcome = 'ok';
CREATE INDEX source_files_newest ON source_files (created) WHERE status = 'ok';
