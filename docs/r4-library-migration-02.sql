CREATE TABLE IF NOT EXISTS r4_folders (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK (category IN ('gaming','work','customer-service','everyday','community','other')),
  parent_id TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  name_key TEXT NOT NULL,
  UNIQUE (category, parent_id, name_key)
);
INSERT OR IGNORE INTO r4_folders (id, category, parent_id, name, name_key)
SELECT folder_key,
  CASE WHEN lower(trim(MIN(folder_name))) IN ('kingshot','whiteout survival') THEN 'gaming' ELSE 'other' END,
  '', MIN(folder_name), lower(trim(MIN(folder_name)))
FROM r4_messages
GROUP BY folder_key;
