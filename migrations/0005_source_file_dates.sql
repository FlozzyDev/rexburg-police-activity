-- The dates a file's kept rows run between (its header can ask for a whole year and hold ten weeks),
-- and the classifications it brought that were not in the known list, as a JSON array.
ALTER TABLE source_files ADD COLUMN first_date TEXT;
ALTER TABLE source_files ADD COLUMN last_date TEXT;
ALTER TABLE source_files ADD COLUMN new_classifications TEXT NOT NULL DEFAULT '[]';

-- A read file that supplies every month of its range that has reports holds all its kept rows in
-- records, so their dates are its own. Any other file is left unknown until it is read again.
UPDATE source_files SET
	first_date = (SELECT min(date) FROM records WHERE source_file = source_files.url),
	last_date = (SELECT max(date) FROM records WHERE source_file = source_files.url)
WHERE status = 'ok' AND range_from IS NOT NULL AND range_to IS NOT NULL
	AND NOT EXISTS (
		SELECT 1 FROM months
		WHERE months.month BETWEEN substr(source_files.range_from, 1, 7)
			AND substr(source_files.range_to, 1, 7)
			AND months.source_file <> source_files.url
	);

-- The stored status document is built again with the new fields.
INSERT INTO snapshots (key, json, built)
	SELECT 'status:changed', 'null', strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
	WHERE EXISTS (SELECT 1 FROM source_files)
	ON CONFLICT (key) DO UPDATE SET built = excluded.built;
