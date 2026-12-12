CREATE TABLE IF NOT EXISTS r4_messages (
  id TEXT PRIMARY KEY,
  folder_key TEXT NOT NULL,
  folder_name TEXT NOT NULL,
  title TEXT NOT NULL,
  title_key TEXT NOT NULL,
  body TEXT NOT NULL,
  language TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'published')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  published_at TEXT,
  signature TEXT NOT NULL DEFAULT '',
  UNIQUE (folder_key, title_key, body, language)
);
CREATE INDEX IF NOT EXISTS r4_messages_status_created ON r4_messages(status, created_at);
CREATE INDEX IF NOT EXISTS r4_messages_folder ON r4_messages(folder_key, status);

CREATE TABLE IF NOT EXISTS r4_folders (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK (category IN ('gaming','work','customer-service','everyday','community','ascii-art','other')),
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
