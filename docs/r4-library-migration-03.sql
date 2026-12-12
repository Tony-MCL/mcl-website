-- Pause submissions during this migration. Run each statement in order.
-- D1/SQLite does not support ALTER COLUMN for an existing CHECK constraint.
-- Keep the original table as a backup until the new schema has been verified.
CREATE TABLE r4_folders_v3 (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK (category IN ('gaming','work','customer-service','everyday','community','ascii-art','other')),
  parent_id TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  name_key TEXT NOT NULL,
  UNIQUE (category, parent_id, name_key)
);
INSERT INTO r4_folders_v3 (id, category, parent_id, name, name_key)
SELECT id, category, parent_id, name, name_key FROM r4_folders;
SELECT (SELECT COUNT(*) FROM r4_folders) AS old_count,
       (SELECT COUNT(*) FROM r4_folders_v3) AS new_count;
-- Only continue if the counts match.
ALTER TABLE r4_folders RENAME TO r4_folders_backup_v2;
ALTER TABLE r4_folders_v3 RENAME TO r4_folders;
-- Verify afterwards; do not rerun on an already migrated database.
SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name = 'r4_folders';
