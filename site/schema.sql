-- Research-question queue.
--
-- Questions the document could not answer, volunteered by readers. These feed
-- the weekly research pass; `npm run queue` exports the new ones as a ready-made
-- research brief.
--
-- Apply with:
--   npx wrangler d1 execute clusterfuk-questions --remote --file=schema.sql

CREATE TABLE IF NOT EXISTS research_questions (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  question   TEXT    NOT NULL,
  -- What the assistant had retrieved when it came up short. Useful for telling
  -- "the document does not cover this" apart from "retrieval missed it".
  context    TEXT,
  -- Only present if the asker volunteered it. Nothing else is recorded: no IP,
  -- no cookie, no analytics.
  contact    TEXT,
  created_at TEXT    NOT NULL,
  status     TEXT    NOT NULL DEFAULT 'new',  -- new | queued | answered | rejected
  notes      TEXT
);

CREATE INDEX IF NOT EXISTS idx_research_questions_status  ON research_questions (status, created_at);
CREATE INDEX IF NOT EXISTS idx_research_questions_created ON research_questions (created_at);
