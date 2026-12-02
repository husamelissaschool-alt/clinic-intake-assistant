-- The database tables for the Clinic Intake Assistant.
-- A teaching example with fictional patients. Not a medical product.
--
-- This is SQLite. The database is one file, server/data/clinic.sqlite, which the server creates
-- from this file and seed.sql the first time it starts. Delete the file (or run `npm run db:reset`)
-- to start over. SQLite has no JSON or array column types, so lists and nested records are stored
-- as JSON text and parsed by the server (see db.ts).

CREATE TABLE IF NOT EXISTS patients (
  id TEXT PRIMARY KEY,
  record_no TEXT NOT NULL UNIQUE,
  first_name TEXT NOT NULL,
  middle_initial TEXT NOT NULL DEFAULT '',
  last_name TEXT NOT NULL,
  date_of_birth TEXT NOT NULL,                -- YYYY-MM-DD
  sex TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT 'English',
  emergency_contact TEXT NOT NULL,            -- JSON: {"name","relation","phone"}
  insurance TEXT,                             -- JSON: {"company","plan","member_id","group_no"}, or NULL
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS intake_forms (
  id INTEGER PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES patients (id) ON DELETE CASCADE,
  visit_date TEXT NOT NULL,                   -- YYYY-MM-DD
  arrived_at TEXT NOT NULL,                   -- HH:MM
  signed_at TEXT NOT NULL,                    -- HH:MM
  reason TEXT NOT NULL,
  started TEXT NOT NULL DEFAULT '',
  pain_score INTEGER NOT NULL DEFAULT 0 CHECK (pain_score BETWEEN 0 AND 10),
  symptoms TEXT NOT NULL DEFAULT '[]',        -- JSON list of strings
  conditions TEXT NOT NULL DEFAULT '[]',      -- JSON list of strings
  medications TEXT NOT NULL DEFAULT '[]',     -- JSON list of {"name","dose","frequency","note"}
  allergies TEXT NOT NULL DEFAULT '[]',       -- JSON list of {"name","reaction"}
  no_known_allergies INTEGER NOT NULL DEFAULT 0,  -- 0 or 1; SQLite has no boolean type
  blood_thinner TEXT NOT NULL DEFAULT '',
  tobacco TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  preferred_times TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ── Week 3 ──────────────────────────────────────────────────────────────────────────────────────
-- One row per model call: the numbers and a label, never the text. Notice what is not here:
-- no patient id, no form text, no answer, no key. db.ts also creates this table on an existing
-- database, so a Week 2 database gains it without `npm run db:reset`.
CREATE TABLE IF NOT EXISTS ai_calls (
  id INTEGER PRIMARY KEY,
  at TEXT NOT NULL,                           -- when the call started, ISO 8601
  feature TEXT NOT NULL,                      -- 'Summarize', 'Test connection', later more
  model TEXT NOT NULL,                        -- the model that was asked
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  seconds REAL NOT NULL DEFAULT 0,            -- measured on the server, pauses between attempts included
  attempts INTEGER NOT NULL DEFAULT 1,
  outcome TEXT NOT NULL                       -- 'success', 'busy', 'timed_out', ... (see usage.ts)
);
-- ── end Week 3 ──────────────────────────────────────────────────────────────────────────────────
