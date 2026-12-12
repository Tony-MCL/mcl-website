-- Run once on an existing database, before testing the new build.
-- Existing published messages fall back to created_at; historical approval times were not stored.
ALTER TABLE r4_messages ADD COLUMN published_at TEXT;
