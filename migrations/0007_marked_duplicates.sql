-- Rows the department marked as duplicates of another case are not stored (src/ingest/duplicates.ts:
-- a synopsis of at most 160 characters matching one of its patterns). Each month keeps how many
-- its source set aside, and each file how many of its rows in place were set aside.
ALTER TABLE months ADD COLUMN set_aside INTEGER NOT NULL DEFAULT 0;
ALTER TABLE source_files ADD COLUMN marked_duplicates INTEGER NOT NULL DEFAULT 0;

-- Rows already stored are counted where they are and removed. A file's rows in months another
-- file supplies were never stored, so its count covers only its stored rows until it is read again.
UPDATE months SET set_aside = (
	SELECT count(*) FROM records r WHERE r.month = months.month AND length(r.synopsis) <= 160 AND (
		r.synopsis LIKE '%duplicat%' OR r.synopsis LIKE 'delete%' OR r.synopsis LIKE '%please delete%'
		OR r.synopsis LIKE '%can be deleted%' OR r.synopsis LIKE '%needs to be deleted%'));
UPDATE source_files SET marked_duplicates = (
	SELECT count(*) FROM records r WHERE r.source_file = source_files.url
		AND length(r.synopsis) <= 160 AND (
		r.synopsis LIKE '%duplicat%' OR r.synopsis LIKE 'delete%' OR r.synopsis LIKE '%please delete%'
		OR r.synopsis LIKE '%can be deleted%' OR r.synopsis LIKE '%needs to be deleted%'));
DELETE FROM records WHERE length(synopsis) <= 160 AND (
	synopsis LIKE '%duplicat%' OR synopsis LIKE 'delete%' OR synopsis LIKE '%please delete%'
	OR synopsis LIKE '%can be deleted%' OR synopsis LIKE '%needs to be deleted%');
-- A month whose rows were all marked has no records left, and a months row always has records.
DELETE FROM months WHERE NOT EXISTS (SELECT 1 FROM records WHERE records.month = months.month);

-- The marks are set again as clearSnapshots sets them, as in 0004.
DELETE FROM snapshots;
INSERT INTO snapshots (key, json, built)
	SELECT 'data:changed', 'null', strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
	WHERE EXISTS (SELECT 1 FROM records);
INSERT INTO snapshots (key, json, built)
	SELECT 'status:changed', 'null', strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
	WHERE EXISTS (SELECT 1 FROM source_files);
