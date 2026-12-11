-- The database tables for the Clinic Intake Assistant.
-- A teaching example with fictional patients. Not a medical product.
--
-- This is SQLite. The database is one file, server/data/clinic.sqlite, which the server creates
-- from this file and seed.ts the first time it starts. Delete the file (or run `npm run db:reset`)
-- to start over. SQLite has no JSON, array or boolean column types, so lists and nested records
-- are stored as JSON text and yes/no answers as 0 or 1; db.ts turns them back.
--
-- The columns follow the paper intake form (public/paper/intake-form-blank.png) section by
-- section, so a nurse typing from a scan and the database agree on what a field is called.

CREATE TABLE IF NOT EXISTS patients (
  id TEXT PRIMARY KEY,
  record_no TEXT NOT NULL UNIQUE,             -- 004-218, given out in order
  first_name TEXT NOT NULL,
  middle_initial TEXT NOT NULL DEFAULT '',
  last_name TEXT NOT NULL,
  date_of_birth TEXT NOT NULL,                -- YYYY-MM-DD
  sex TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT 'English',
  interpreter_needed INTEGER NOT NULL DEFAULT 0,  -- 0 or 1
  address TEXT NOT NULL DEFAULT '{"street":"","city":"","state":"","zip":""}',  -- JSON
  emergency_contact TEXT NOT NULL,            -- JSON: {"name","relation","phone"}
  insurance TEXT,                             -- JSON: {"company","plan","member_id","group_no"}, or NULL for none
  primary_care TEXT NOT NULL DEFAULT '',      -- the patient's regular doctor, as written
  pharmacy TEXT NOT NULL DEFAULT '',
  preferred_contact TEXT NOT NULL DEFAULT '', -- Phone call, Text message, Email
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS intake_forms (
  id INTEGER PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES patients (id) ON DELETE CASCADE,
  visit_date TEXT NOT NULL,                   -- YYYY-MM-DD
  arrived_at TEXT NOT NULL,                   -- HH:MM, written by the nurse at check-in

  -- Visit
  reason TEXT NOT NULL,                       -- in the patient's words
  started TEXT NOT NULL DEFAULT '',
  better_worse TEXT NOT NULL DEFAULT '',
  pain_score INTEGER CHECK (pain_score IS NULL OR pain_score BETWEEN 0 AND 10),  -- NULL when left blank
  fever_at_home TEXT NOT NULL DEFAULT '',

  -- Symptoms
  symptoms TEXT NOT NULL DEFAULT '[]',        -- JSON list of the boxes checked

  -- History
  conditions TEXT NOT NULL DEFAULT '[]',      -- JSON list of the boxes checked
  surgeries TEXT NOT NULL DEFAULT '[]',       -- JSON list of {"what","year"}
  family_history TEXT NOT NULL DEFAULT '[]',  -- JSON list of the boxes checked

  -- Medications
  medications TEXT NOT NULL DEFAULT '[]',     -- JSON list of {"name","dose","frequency","last_taken","prescribed_by"}
  no_medications INTEGER NOT NULL DEFAULT 0,  -- the "I take no medications" box
  blood_thinner TEXT NOT NULL DEFAULT '',

  -- Allergies
  allergies TEXT NOT NULL DEFAULT '[]',       -- JSON list of {"name","reaction","severity"}
  no_known_allergies INTEGER NOT NULL DEFAULT 0,

  -- Habits and risk
  tobacco TEXT NOT NULL DEFAULT '',
  alcohol TEXT NOT NULL DEFAULT '',
  pregnancy TEXT NOT NULL DEFAULT '',
  recent_travel TEXT NOT NULL DEFAULT '',
  exposure_ill TEXT NOT NULL DEFAULT '',

  -- Care
  preferred_times TEXT NOT NULL DEFAULT '',

  -- Anything else
  notes TEXT NOT NULL DEFAULT '',

  -- Nurse section: vitals at the desk, kept as written
  temperature TEXT NOT NULL DEFAULT '',
  pulse TEXT NOT NULL DEFAULT '',
  blood_pressure TEXT NOT NULL DEFAULT '',
  oxygen TEXT NOT NULL DEFAULT '',
  nurse_note TEXT NOT NULL DEFAULT '',

  -- Sign-off
  signed_by TEXT NOT NULL DEFAULT 'Patient',
  signed_at TEXT NOT NULL DEFAULT '',         -- HH:MM

  -- The scanned paper form, if there is one. "fixtures/<file>" ships with the app in
  -- server/scans/; "uploads/<file>" was uploaded through the page and sits in server/data/scans/.
  scan_file TEXT,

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

-- ── Week 5 ──────────────────────────────────────────────────────────────────────────────────────
-- The conversation about one visit, for Ask about this patient. The model keeps nothing between
-- calls, so this table is the conversation: the server reads it and sends it with every question.
-- Only finished exchanges are written, a question and its answer together. Deleting a visit
-- deletes its conversation. db.ts also creates this table on an existing database.
CREATE TABLE IF NOT EXISTS chat_messages (
  id INTEGER PRIMARY KEY,
  form_id INTEGER NOT NULL REFERENCES intake_forms (id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('nurse', 'assistant')),
  text TEXT NOT NULL,                         -- the question, or the finished answer
  at TEXT NOT NULL,                           -- ISO 8601
  unchecked INTEGER NOT NULL DEFAULT 0,       -- 1 when the answer quotes words that are not on the form
  input_tokens INTEGER NOT NULL DEFAULT 0,    -- for an answer: the tokens sent, conversation included
  output_tokens INTEGER NOT NULL DEFAULT 0,
  seconds REAL NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS chat_messages_form ON chat_messages (form_id);
-- ── end Week 5 ──────────────────────────────────────────────────────────────────────────────────

-- ── Week 6 ──────────────────────────────────────────────────────────────────────────────────────
-- The clinic documents, split into passages, each with its vector: the index for Check against
-- clinic rules. The vector is a JSON list of numbers in an ordinary text column: no extension, no
-- vector database; a few dozen passages are compared in a loop (retrieval.ts). The model and the
-- size that made each vector are stored beside it, because vectors from two models cannot be
-- compared. The table is empty in a fresh copy of the app: indexing needs the student's own key,
-- so it runs when asked (Settings, or npm run index-documents). db.ts also creates this table on
-- an existing database.
CREATE TABLE IF NOT EXISTS passages (
  id INTEGER PRIMARY KEY,
  document TEXT NOT NULL,                     -- the document's title, its first "# " line
  section TEXT NOT NULL,                      -- the "## " heading the passage sits under
  position INTEGER NOT NULL,                  -- the piece's number within the section, 0 first
  text TEXT NOT NULL,
  text_hash TEXT NOT NULL,                    -- so an unchanged passage is not embedded again
  vector TEXT NOT NULL,                       -- JSON list of numbers
  model TEXT NOT NULL,                        -- the embedding model that made the vector
  dimensions INTEGER NOT NULL,                -- how many numbers the vector has
  indexed_at TEXT NOT NULL                    -- ISO 8601
);
-- ── end Week 6 ──────────────────────────────────────────────────────────────────────────────────
