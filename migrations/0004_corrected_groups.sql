-- Records keep the group they were given when stored; these classifications moved group
-- (docs/architecture.md, Groups), so stored rows and every stored document follow them. The marks are
-- set again as clearSnapshots sets them, so a document built while this runs is not taken as fresh.
UPDATE records SET group_id = 'welfare'
	WHERE classification IN ('SECURITY CHECK', 'MEDICAL', 'MISSING PERSON', 'MISCELLANEOUS');
UPDATE records SET group_id = 'service' WHERE classification = 'PROPERTY';
UPDATE records SET group_id = 'disturbances' WHERE classification = 'OBSTRUCT JUSTICE';
UPDATE records SET group_id = 'other' WHERE classification = 'DEPARTMENT INFO';
DELETE FROM snapshots;
-- A database with no records has no document built from the old groups, so it needs no mark.
INSERT INTO snapshots (key, json, built)
	SELECT 'data:changed', 'null', strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
	WHERE EXISTS (SELECT 1 FROM records);
INSERT INTO snapshots (key, json, built)
	SELECT 'status:changed', 'null', strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
	WHERE EXISTS (SELECT 1 FROM records);
