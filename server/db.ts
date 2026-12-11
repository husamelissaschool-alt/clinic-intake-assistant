// The database layer: the only file in the project that speaks SQL.
//
// SQLite ships inside Node.js (the node:sqlite module, Node 22.13 or newer), so there is nothing
// to install and no account to create. The whole database is one file, server/data/clinic.sqlite.
// The first time the server starts it creates that file from schema.sql and loads the twelve
// sample patients from seed.ts, so a fresh copy of the project works with `npm run dev` and
// nothing else. To start over, stop the server and run `npm run db:reset`.
import { mkdirSync, readFileSync, renameSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import type { IntakeFormRow, NewPatient, PatientRow } from '../src/lib/types.ts'
import { SEED_PATIENTS, type SeedForm, type SeedPatient } from './seed.ts'
// ── Week 3 ─────────────────────────────────────────────────────────────────────────────────────
import type { Feature, Outcome, UsageRecord } from './usage.ts'
// ── end Week 3 ─────────────────────────────────────────────────────────────────────────────────
// Week 6 adds the passages table (the index of the clinic documents) and its four functions, between Week 6 markers.

/** The folder this file is in, so the paths below work no matter where `node` was started. */
const here = dirname(fileURLToPath(import.meta.url))
/** Where the database file lives. The data folder is ignored by Git. */
export const DB_PATH = join(here, 'data', 'clinic.sqlite')

/**
 * Opens the database. If it does not exist yet, creates it and loads the sample patients. If it
 * exists but was made by an older version of the app (its intake_forms table has no scan_file
 * column), it is set aside under a new name and a fresh one is created, so nobody has to delete
 * anything by hand after updating.
 */
export function openDatabase(path: string = DB_PATH): DatabaseSync {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  let db = new DatabaseSync(path)
  if (hasTable(db, 'patients') && !hasColumn(db, 'intake_forms', 'scan_file')) {
    db.close()
    const setAside = `${path}.before-${new Date().toISOString().slice(0, 10)}`
    renameSync(path, setAside)
    console.log(`The database was made by an older version of the app. It was kept as ${setAside} and a new one was created.`)
    db = new DatabaseSync(path)
  }
  db.exec('PRAGMA foreign_keys = ON')
  if (!hasTable(db, 'patients')) {
    db.exec(readFileSync(join(here, 'schema.sql'), 'utf8'))
    seedDatabase(db, SEED_PATIENTS)
    if (path !== ':memory:') console.log(`Created the database with the ${SEED_PATIENTS.length} sample patients: ${path}`)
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
  // ── Week 5 ───────────────────────────────────────────────────────────────────────────────────
  // The same for the conversation table: a Week 4 database gains it on the next start.
  db.exec(`CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY,
    form_id INTEGER NOT NULL REFERENCES intake_forms (id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('nurse', 'assistant')),
    text TEXT NOT NULL,
    at TEXT NOT NULL,
    unchecked INTEGER NOT NULL DEFAULT 0,
    input_tokens INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0,
    seconds REAL NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS chat_messages_form ON chat_messages (form_id)`)
  // ── end Week 5 ───────────────────────────────────────────────────────────────────────────────
  // ── Week 6 ───────────────────────────────────────────────────────────────────────────────────
  // The same for the passages table: a Week 5 database gains it on the next start, empty.
  db.exec(`CREATE TABLE IF NOT EXISTS passages (
    id INTEGER PRIMARY KEY,
    document TEXT NOT NULL,
    section TEXT NOT NULL,
    position INTEGER NOT NULL,
    text TEXT NOT NULL,
    text_hash TEXT NOT NULL,
    vector TEXT NOT NULL,
    model TEXT NOT NULL,
    dimensions INTEGER NOT NULL,
    indexed_at TEXT NOT NULL
  )`)
  // ── end Week 6 ───────────────────────────────────────────────────────────────────────────────
  return db
}

function hasTable(db: DatabaseSync, name: string): boolean {
  return db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name) !== undefined
}

function hasColumn(db: DatabaseSync, table: string, column: string): boolean {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as unknown as { name: string }[]
  return columns.some((c) => c.name === column)
}

/** Loads the sample patients. Safe to run on an empty database only; openDatabase calls it once. */
export function seedDatabase(db: DatabaseSync, patients: SeedPatient[]): void {
  db.exec('BEGIN')
  try {
    for (const { intake_forms, ...patient } of patients) {
      insertPatientRow(db, patient)
      for (const form of intake_forms) insertForm(db, patient.id, form)
    }
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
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

// ── Week 5 ─────────────────────────────────────────────────────────────────────────────────
/** One saved message of a conversation, as the page and chatHistory.ts use it. */
export type ChatMessage = {
  id: number
  role: 'nurse' | 'assistant'
  text: string
  at: string
  /** True for an answer that quotes words that are not on the form. */
  unchecked: boolean
  /** For an answer: what it cost and how long it took. 0 for a question. */
  inputTokens: number
  outputTokens: number
  seconds: number
}

/** The numbers kept with an answer. */
export type AnswerNumbers = { unchecked: boolean; inputTokens: number; outputTokens: number; seconds: number }

type ChatSql = {
  id: number; role: 'nurse' | 'assistant'; text: string; at: string
  unchecked: number; input_tokens: number; output_tokens: number; seconds: number
}

/** One visit's conversation, oldest first. */
export function listChat(db: DatabaseSync, formId: number): ChatMessage[] {
  const rows = db
    .prepare('SELECT id, role, text, at, unchecked, input_tokens, output_tokens, seconds FROM chat_messages WHERE form_id = ? ORDER BY id')
    .all(formId) as unknown as ChatSql[]
  return rows.map((r) => ({
    id: r.id, role: r.role, text: r.text, at: r.at, unchecked: r.unchecked === 1,
    inputTokens: r.input_tokens, outputTokens: r.output_tokens, seconds: r.seconds,
  }))
}

/**
 * Saves one finished exchange: the question and its answer, together or not at all. A question is
 * never saved on its own, so a failed turn leaves nothing behind in the conversation.
 */
export function addExchange(db: DatabaseSync, formId: number, question: string, answer: string, numbers: AnswerNumbers, at: string = new Date().toISOString()): void {
  const insert = db.prepare(
    'INSERT INTO chat_messages (form_id, role, text, at, unchecked, input_tokens, output_tokens, seconds) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  )
  db.exec('BEGIN')
  try {
    insert.run(formId, 'nurse', question, at, 0, 0, 0, 0)
    insert.run(formId, 'assistant', answer, at, numbers.unchecked ? 1 : 0, numbers.inputTokens, numbers.outputTokens, numbers.seconds)
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}

/** Start over: deletes one visit's conversation and nothing else. Returns how many messages went. */
export function clearChat(db: DatabaseSync, formId: number): number {
  return Number(db.prepare('DELETE FROM chat_messages WHERE form_id = ?').run(formId).changes)
}
// ── end Week 5 ─────────────────────────────────────────────────────────────────────────────

// ── Week 6 ─────────────────────────────────────────────────────────────────────────────────
/** One passage as stored: the splitter's fields, the vector, and which model made it. */
export type StoredPassage = {
  id: number
  document: string
  section: string
  position: number
  text: string
  textHash: string
  vector: number[]
  model: string
  dimensions: number
  indexedAt: string
}

/** A passage about to be stored: everything but the id. */
export type NewPassage = Omit<StoredPassage, 'id'>

type PassageSql = {
  id: number; document: string; section: string; position: number; text: string
  text_hash: string; vector: string; model: string; dimensions: number; indexed_at: string
}

const toStored = (r: PassageSql): StoredPassage => ({
  id: r.id, document: r.document, section: r.section, position: r.position, text: r.text,
  textHash: r.text_hash, vector: JSON.parse(r.vector) as number[], model: r.model, dimensions: r.dimensions, indexedAt: r.indexed_at,
})

/** Every stored passage with its vector, in document order. A few dozen rows: small enough to read whole on every check. */
export function listPassages(db: DatabaseSync): StoredPassage[] {
  const rows = db
    .prepare('SELECT id, document, section, position, text, text_hash, vector, model, dimensions, indexed_at FROM passages ORDER BY document, id')
    .all() as unknown as PassageSql[]
  return rows.map(toStored)
}

/** One passage by id, for the nurse to open a source, or null. */
export function getPassage(db: DatabaseSync, id: number): StoredPassage | null {
  const row = db
    .prepare('SELECT id, document, section, position, text, text_hash, vector, model, dimensions, indexed_at FROM passages WHERE id = ?')
    .get(id) as unknown as PassageSql | undefined
  return row ? toStored(row) : null
}

/** Stores a batch of newly embedded passages, together or not at all. */
export function addPassages(db: DatabaseSync, passages: NewPassage[]): void {
  const insert = db.prepare(
    'INSERT INTO passages (document, section, position, text, text_hash, vector, model, dimensions, indexed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  )
  db.exec('BEGIN')
  try {
    for (const p of passages) insert.run(p.document, p.section, p.position, p.text, p.textHash, JSON.stringify(p.vector), p.model, p.dimensions, p.indexedAt)
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}

/** Removes passages that are no longer in the documents, or were made by another model. Returns how many went. */
export function removePassages(db: DatabaseSync, ids: number[]): number {
  if (ids.length === 0) return 0
  const remove = db.prepare('DELETE FROM passages WHERE id = ?')
  let count = 0
  db.exec('BEGIN')
  try {
    for (const id of ids) count += Number(remove.run(id).changes)
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
  return count
}
// ── end Week 6 ─────────────────────────────────────────────────────────────────────────────

// ── Writing ─────────────────────────────────────────────────────────────────────────────────────

/**
 * Saves a new patient with today's intake form, as the New patient screen sends them. The
 * database gives out the id and the next record number. Returns both and the form's id, which
 * the scan file is named after.
 */
export function createPatient(db: DatabaseSync, { patient, form }: Pick<NewPatient, 'patient' | 'form'>): { id: string; record_no: string; formId: number } {
  const id = crypto.randomUUID()
  const record_no = nextRecordNo(db)
  db.exec('BEGIN')
  try {
    insertPatientRow(db, { ...patient, id, record_no })
    const formId = insertForm(db, id, { ...form, scan_file: null })
    db.exec('COMMIT')
    return { id, record_no, formId }
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}

/** Record numbers run in order: 004-218, 004-219, ... The next one is the highest so far plus one. */
export function nextRecordNo(db: DatabaseSync): string {
  const row = db.prepare('SELECT record_no FROM patients ORDER BY record_no DESC LIMIT 1').get() as { record_no: string } | undefined
  if (!row) return '004-001'
  const [prefix, number] = row.record_no.split('-')
  return `${prefix}-${String(Number(number) + 1).padStart(3, '0')}`
}

/** Writes the scan's file name on a form once the file has been saved (see scans.ts). */
export function setScanFile(db: DatabaseSync, formId: number, file: string): void {
  db.prepare('UPDATE intake_forms SET scan_file = ? WHERE id = ?').run(file, formId)
}

/** The scan file name of one form, or null when it has none or the form does not exist. */
export function getScanFile(db: DatabaseSync, formId: number): string | null {
  const row = db.prepare('SELECT scan_file FROM intake_forms WHERE id = ?').get(formId) as { scan_file: string | null } | undefined
  return row?.scan_file ?? null
}

function insertPatientRow(db: DatabaseSync, p: Omit<PatientRow, 'intake_forms'>): void {
  db.prepare(
    `INSERT INTO patients (id, record_no, first_name, middle_initial, last_name, date_of_birth, sex, phone, email, language,
       interpreter_needed, address, emergency_contact, insurance, primary_care, pharmacy, preferred_contact)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    p.id, p.record_no, p.first_name, p.middle_initial, p.last_name, p.date_of_birth, p.sex, p.phone, p.email, p.language,
    p.interpreter_needed ? 1 : 0, JSON.stringify(p.address), JSON.stringify(p.emergency_contact),
    p.insurance === null ? null : JSON.stringify(p.insurance), p.primary_care, p.pharmacy, p.preferred_contact,
  )
}

function insertForm(db: DatabaseSync, patientId: string, f: SeedForm): number {
  const result = db.prepare(
    `INSERT INTO intake_forms (patient_id, visit_date, arrived_at, reason, started, better_worse, pain_score, fever_at_home,
       symptoms, conditions, surgeries, family_history, medications, no_medications, blood_thinner, allergies, no_known_allergies,
       tobacco, alcohol, pregnancy, recent_travel, exposure_ill, preferred_times, notes,
       temperature, pulse, blood_pressure, oxygen, nurse_note, signed_by, signed_at, scan_file)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    patientId, f.visit_date, f.arrived_at, f.reason, f.started, f.better_worse, f.pain_score, f.fever_at_home,
    JSON.stringify(f.symptoms), JSON.stringify(f.conditions), JSON.stringify(f.surgeries), JSON.stringify(f.family_history),
    JSON.stringify(f.medications), f.no_medications ? 1 : 0, f.blood_thinner, JSON.stringify(f.allergies), f.no_known_allergies ? 1 : 0,
    f.tobacco, f.alcohol, f.pregnancy, f.recent_travel, f.exposure_ill, f.preferred_times, f.notes,
    f.temperature, f.pulse, f.blood_pressure, f.oxygen, f.nurse_note, f.signed_by, f.signed_at, f.scan_file,
  )
  return Number(result.lastInsertRowid)
}

// ── Reading ─────────────────────────────────────────────────────────────────────────────────────

// A row straight out of SQLite. The JSON columns are still text and the yes/no columns are 0 or 1.
type PatientSql = Omit<PatientRow, 'interpreter_needed' | 'address' | 'emergency_contact' | 'insurance' | 'intake_forms'> & {
  interpreter_needed: number
  address: string
  emergency_contact: string
  insurance: string | null
}
type FormSql = Omit<IntakeFormRow, 'symptoms' | 'conditions' | 'surgeries' | 'family_history' | 'medications' | 'allergies' | 'no_medications' | 'no_known_allergies'> & {
  patient_id: string
  symptoms: string
  conditions: string
  surgeries: string
  family_history: string
  medications: string
  allergies: string
  no_medications: number
  no_known_allergies: number
}

const PATIENT_COLUMNS =
  'id, record_no, first_name, middle_initial, last_name, date_of_birth, sex, phone, email, language, interpreter_needed, address, emergency_contact, insurance, primary_care, pharmacy, preferred_contact'
const FORM_COLUMNS =
  'id, patient_id, visit_date, arrived_at, reason, started, better_worse, pain_score, fever_at_home, symptoms, conditions, surgeries, family_history, ' +
  'medications, no_medications, blood_thinner, allergies, no_known_allergies, tobacco, alcohol, pregnancy, recent_travel, exposure_ill, preferred_times, notes, ' +
  'temperature, pulse, blood_pressure, oxygen, nurse_note, signed_by, signed_at, scan_file'

/** Every patient with their intake forms, newest visit first, in the shape the page expects. */
export function listPatients(db: DatabaseSync): PatientRow[] {
  const patients = db.prepare(`SELECT ${PATIENT_COLUMNS} FROM patients ORDER BY record_no`).all() as unknown as PatientSql[]
  const forms = db.prepare(`SELECT ${FORM_COLUMNS} FROM intake_forms ORDER BY visit_date DESC, arrived_at DESC, id DESC`).all() as unknown as FormSql[]
  return patients.map((p) => ({
    ...p,
    interpreter_needed: p.interpreter_needed === 1,
    address: JSON.parse(p.address),
    emergency_contact: JSON.parse(p.emergency_contact),
    insurance: p.insurance === null ? null : JSON.parse(p.insurance),
    intake_forms: forms.filter((f) => f.patient_id === p.id).map(toFormRow),
  }))
}

/** One patient by id, in the same shape, or null. The server answers a Save with this. */
export function getPatient(db: DatabaseSync, id: string): PatientRow | null {
  return listPatients(db).find((p) => p.id === id) ?? null
}

/** Turns the JSON text columns back into lists and the 0/1 columns back into booleans. */
function toFormRow({ patient_id: _patientId, ...f }: FormSql): IntakeFormRow {
  return {
    ...f,
    symptoms: JSON.parse(f.symptoms),
    conditions: JSON.parse(f.conditions),
    surgeries: JSON.parse(f.surgeries),
    family_history: JSON.parse(f.family_history),
    medications: JSON.parse(f.medications),
    allergies: JSON.parse(f.allergies),
    no_medications: f.no_medications === 1,
    no_known_allergies: f.no_known_allergies === 1,
  }
}
