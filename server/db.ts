// The database layer: the only file in the project that speaks SQL.
//
// SQLite ships inside Node.js (the node:sqlite module, Node 22.13 or newer), so there is nothing
// to install and no account to create. The whole database is one file, server/data/clinic.sqlite.
// The first time the server starts it creates that file from schema.sql and seed.sql, so a fresh
// copy of the project works with `npm run dev` and nothing else. To start over, stop the server
// and run `npm run db:reset`.
import { mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import type { IntakeFormRow, PatientRow } from '../src/lib/types.ts'
// ── Week 3 ─────────────────────────────────────────────────────────────────────────────────────
import type { Feature, Outcome, UsageRecord } from './usage.ts'
// ── end Week 3 ─────────────────────────────────────────────────────────────────────────────────

/** The folder this file is in, so the paths below work no matter where `node` was started. */
const here = dirname(fileURLToPath(import.meta.url))
/** Where the database file lives. The data folder is ignored by Git. */
export const DB_PATH = join(here, 'data', 'clinic.sqlite')

/** Opens the database. If it does not exist yet, creates it and loads the six sample patients. */
export function openDatabase(path: string = DB_PATH): DatabaseSync {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  db.exec('PRAGMA foreign_keys = ON')
  const hasTables = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'patients'").get()
  if (!hasTables) {
    db.exec(readFileSync(join(here, 'schema.sql'), 'utf8'))
    db.exec(readFileSync(join(here, 'seed.sql'), 'utf8'))
    console.log(`Created the database with the sample patients: ${path}`)
  }
  // ── Week 3 ───────────────────────────────────────────────────────────────────────────────────
  // A database made in Week 2 has no ai_calls table. IF NOT EXISTS adds it on the next start and
  // does nothing on a database that already has it, so nobody needs to reset their data.
  db.exec(`CREATE TABLE IF NOT EXISTS ai_calls (
    id INTEGER PRIMARY KEY,
    at TEXT NOT NULL,
    feature TEXT NOT NULL,
    model TEXT NOT NULL,
    input_tokens INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0,
    seconds REAL NOT NULL DEFAULT 0,
    attempts INTEGER NOT NULL DEFAULT 1,
    outcome TEXT NOT NULL
  )`)
  // ── end Week 3 ───────────────────────────────────────────────────────────────────────────────
  return db
}

// ── Week 3 ─────────────────────────────────────────────────────────────────────────────────────
/** Keeps one usage record. Called once per model call, whether it worked or not. */
export function recordCall(db: DatabaseSync, row: UsageRecord): void {
  db.prepare(
    'INSERT INTO ai_calls (at, feature, model, input_tokens, output_tokens, seconds, attempts, outcome) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  ).run(row.at, row.feature, row.model, row.inputTokens, row.outputTokens, row.seconds, row.attempts, row.outcome)
}

/** A row as SQLite returns it: snake_case columns, which the function below turns back into a UsageRecord. */
type CallSql = {
  at: string
  feature: Feature
  model: string
  input_tokens: number
  output_tokens: number
  seconds: number
  attempts: number
  outcome: Outcome
}

/** Today's calls, newest first. "Today" is this computer's day: midnight to now, local time. */
export function listCallsToday(db: DatabaseSync, now: Date = new Date()): UsageRecord[] {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString()
  const rows = db
    .prepare('SELECT at, feature, model, input_tokens, output_tokens, seconds, attempts, outcome FROM ai_calls WHERE at >= ? ORDER BY at DESC, id DESC')
    .all(midnight) as unknown as CallSql[]
  return rows.map((r) => ({
    at: r.at,
    feature: r.feature,
    model: r.model,
    inputTokens: r.input_tokens,
    outputTokens: r.output_tokens,
    seconds: r.seconds,
    attempts: r.attempts,
    outcome: r.outcome,
  }))
}
// ── end Week 3 ─────────────────────────────────────────────────────────────────────────────────

// A row straight out of SQLite. The JSON columns are still text and the boolean is still 0 or 1.
type PatientSql = Omit<PatientRow, 'emergency_contact' | 'insurance' | 'intake_forms'> & {
  emergency_contact: string
  insurance: string | null
}
type FormSql = Omit<IntakeFormRow, 'symptoms' | 'conditions' | 'medications' | 'allergies' | 'no_known_allergies'> & {
  patient_id: string
  symptoms: string
  conditions: string
  medications: string
  allergies: string
  no_known_allergies: number
}

const PATIENT_COLUMNS =
  'id, record_no, first_name, middle_initial, last_name, date_of_birth, sex, phone, email, language, emergency_contact, insurance'
const FORM_COLUMNS =
  'patient_id, visit_date, arrived_at, signed_at, reason, started, pain_score, symptoms, conditions, medications, allergies, no_known_allergies, blood_thinner, tobacco, notes, preferred_times'

/** Every patient with their intake forms, newest form first, in the shape the page expects. */
export function listPatients(db: DatabaseSync): PatientRow[] {
  const patients = db.prepare(`SELECT ${PATIENT_COLUMNS} FROM patients ORDER BY record_no`).all() as unknown as PatientSql[]
  const forms = db.prepare(`SELECT ${FORM_COLUMNS} FROM intake_forms ORDER BY visit_date DESC, id DESC`).all() as unknown as FormSql[]
  return patients.map((p) => ({
    ...p,
    emergency_contact: JSON.parse(p.emergency_contact),
    insurance: p.insurance === null ? null : JSON.parse(p.insurance),
    intake_forms: forms.filter((f) => f.patient_id === p.id).map(toFormRow),
  }))
}

/** Turns the JSON text columns back into lists and the 0/1 column back into a boolean. */
function toFormRow({ patient_id: _patientId, ...f }: FormSql): IntakeFormRow {
  return {
    ...f,
    symptoms: JSON.parse(f.symptoms),
    conditions: JSON.parse(f.conditions),
    medications: JSON.parse(f.medications),
    allergies: JSON.parse(f.allergies),
    no_known_allergies: f.no_known_allergies === 1,
  }
}
