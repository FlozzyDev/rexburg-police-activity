-- What an accepted file is worth knowing but is no problem (a new classification, a month a newer
-- file supplies, a row set aside) is kept apart from the problems, as a JSON array.
ALTER TABLE ingest_runs ADD COLUMN notes TEXT NOT NULL DEFAULT '[]';

-- Known classifications whose rows in a file often open with the same capitalized words.
ALTER TABLE source_files ADD COLUMN possible_classifications TEXT NOT NULL DEFAULT '[]';

-- A file's new classifications now carry their row count and whether the name is certain. A name
-- stored before that has neither, so it is marked uncertain with no count.
UPDATE source_files SET new_classifications = (
	SELECT json_group_array(json_object('name', value, 'rows', 0, 'uncertain', json('true')))
	FROM json_each(source_files.new_classifications)
) WHERE new_classifications <> '[]';

INSERT INTO snapshots (key, json, built)
	SELECT 'status:changed', 'null', strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
	WHERE EXISTS (SELECT 1 FROM source_files)
	ON CONFLICT (key) DO UPDATE SET built = excluded.built;
