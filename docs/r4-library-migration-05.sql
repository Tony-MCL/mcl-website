-- Run once on an existing database, before testing the new build.
ALTER TABLE r4_messages ADD COLUMN signature TEXT NOT NULL DEFAULT '';
