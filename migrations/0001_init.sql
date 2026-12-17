CREATE TABLE records (
	id TEXT PRIMARY KEY,
	date TEXT NOT NULL,
	month TEXT NOT NULL,
	classification TEXT NOT NULL,
	group_id TEXT NOT NULL,
	synopsis TEXT NOT NULL,
	source_file TEXT NOT NULL
);

CREATE INDEX records_date ON records (date);
CREATE INDEX records_month ON records (month);
CREATE INDEX records_classification ON records (classification);
CREATE INDEX records_group_id ON records (group_id);

CREATE VIRTUAL TABLE records_fts USING fts5 (
	synopsis,
	content = 'records',
	content_rowid = 'rowid'
);

CREATE TRIGGER records_fts_insert AFTER INSERT ON records BEGIN
	INSERT INTO records_fts (rowid, synopsis) VALUES (new.rowid, new.synopsis);
END;

CREATE TRIGGER records_fts_delete AFTER DELETE ON records BEGIN
	INSERT INTO records_fts (records_fts, rowid, synopsis) VALUES ('delete', old.rowid, old.synopsis);
END;

CREATE TRIGGER records_fts_update AFTER UPDATE ON records BEGIN
	INSERT INTO records_fts (records_fts, rowid, synopsis) VALUES ('delete', old.rowid, old.synopsis);
	INSERT INTO records_fts (rowid, synopsis) VALUES (new.rowid, new.synopsis);
END;

CREATE TABLE months (
	month TEXT PRIMARY KEY,
	source_file TEXT NOT NULL,
	source_created TEXT
);

CREATE TABLE source_files (
	url TEXT PRIMARY KEY,
	label TEXT NOT NULL,
	etag TEXT,
	last_modified TEXT,
	sha256 TEXT,
	created TEXT,
	range_from TEXT,
	range_to TEXT,
	stated_total INTEGER,
	r2_key TEXT,
	first_seen TEXT NOT NULL,
	last_checked TEXT NOT NULL,
	status TEXT NOT NULL
);

CREATE TABLE ingest_runs (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	started TEXT NOT NULL,
	finished TEXT,
	outcome TEXT CHECK (outcome IN ('ok', 'nothing new', 'refused', 'failed')),
	file_url TEXT,
	added INTEGER NOT NULL DEFAULT 0,
	removed INTEGER NOT NULL DEFAULT 0,
	problems TEXT NOT NULL DEFAULT '[]'
);

CREATE INDEX ingest_runs_started ON ingest_runs (started);
