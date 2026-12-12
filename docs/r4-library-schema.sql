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
  UNIQUE (folder_key, title_key, body, language)
);
CREATE INDEX IF NOT EXISTS r4_messages_status_created ON r4_messages(status, created_at);
CREATE INDEX IF NOT EXISTS r4_messages_folder ON r4_messages(folder_key, status);
