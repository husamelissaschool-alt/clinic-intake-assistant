// NEW IN WEEK 8. This file did not exist before.
//
// Scoring by code: how many boxes of a scanned form did the model read right? The twelve sample
// patients have both a scan and a typed record, so the record is the answer key. Forty-six boxes on
// each form, twelve forms, 552 in all. Plain functions: no model, no database, no network.
//
// A score is only as clear as its rules. These are the rules for what counts as a match:
//   1. capitals do not matter                       "yes" is "Yes"
//   2. extra spaces and a final period do not matter
//   3. empty, missing and null are all an empty box
//   4. the order of ticked boxes and of table rows does not matter
//   5. a table is one box: one wrong cell makes the whole table a miss
//   6. everything else must be the same, accents included   "Lindquist" is not "Lindqvist"
//
// And one rule for a miss: whose is it? When the paper itself does not show what the record says
// (paperKey.ts), and the model copied what the paper does show, the miss is the paper's. Any other
// miss is the model's. Both are always counted and always shown: the nurse has to fix both.
import { PAPER, type PaperNote } from './paperKey.ts'
import type { IntakeFormRow, Patient, ScanMiss, ScanReading } from '../src/lib/types.ts'

/** The boxes that are scored. "None" beside the insurance is left out: the record has no field for that tick. */
export type ScoredReading = Omit<ScanReading, 'no_insurance'>

/** One form, scored. */
export type FormScore = { matched: number; fields: number; misses: ScanMiss[] }

/** The typed record in the shape of a reading, so the two can be compared box by box. */
export function answerKey(p: Patient, f: IntakeFormRow): ScoredReading {
  return {
    first_name: p.first_name, middle_initial: p.middle_initial, last_name: p.last_name,
    date_of_birth: p.date_of_birth, sex: p.sex, phone: p.phone, email: p.email, language: p.language, interpreter_needed: p.interpreter_needed,
    street: p.address.street, city: p.address.city, state: p.address.state, zip: p.address.zip,
    emergency_name: p.emergency_contact.name, emergency_relation: p.emergency_contact.relation, emergency_phone: p.emergency_contact.phone,
    insurance_company: p.insurance?.company ?? '', insurance_plan: p.insurance?.plan ?? '',
    insurance_member_id: p.insurance?.member_id ?? '', insurance_group_no: p.insurance?.group_no ?? '',
    reason: f.reason, started: f.started, better_worse: f.better_worse, pain_score: f.pain_score, fever_at_home: f.fever_at_home,
    symptoms: f.symptoms, conditions: f.conditions, surgeries: f.surgeries, family_history: f.family_history,
    no_medications: f.no_medications, medications: f.medications, blood_thinner: f.blood_thinner,
    no_known_allergies: f.no_known_allergies, allergies: f.allergies,
    tobacco: f.tobacco, alcohol: f.alcohol, pregnancy: f.pregnancy, recent_travel: f.recent_travel, exposure_ill: f.exposure_ill,
    primary_care: p.primary_care, pharmacy: p.pharmacy, preferred_contact: p.preferred_contact, preferred_times: f.preferred_times,
    notes: f.notes, signed_by: f.signed_by, signed_at: f.signed_at,
  }
}

/** A value written the one way that rules 1 to 4 ask for. Two values match when these are equal. */
export function plain(value: unknown): string {
  if (Array.isArray(value)) return value.map(plain).sort().join(' | ')
  if (typeof value === 'object' && value !== null) {
    return Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([column, cell]) => `${column}: ${plain(cell)}`).join(', ')
  }
  return String(value ?? '').toLowerCase().replace(/\s+/g, ' ').trim().replace(/[\s.]+$/, '')
}

/** Whether a reading and a record say the same thing in one box. */
export function matches(read: unknown, record: unknown): boolean {
  return plain(read) === plain(record)
}

/** Compares one reading with one typed record, box by box. `paper` is what paperKey.ts says about this form. */
export function scoreReading(reading: ScanReading, key: ScoredReading, paper: PaperNote[] = []): FormScore {
  const names = Object.keys(key) as (keyof ScoredReading)[]
  const misses: ScanMiss[] = []
  for (const field of names) {
    if (matches(reading[field], key[field])) continue
    const note = paper.find((n) => n.field === field)
    const copiedThePaper = note !== undefined && matches(reading[field], note.shows)
    misses.push({ field, record: show(key[field]), read: show(reading[field]), whose: copiedThePaper ? 'paper' : 'model' })
  }
  return { matched: names.length - misses.length, fields: names.length, misses }
}

/** What paperKey.ts says about one patient's form. Most forms have a line or two, some have none. */
export function paperNotes(recordNo: string): PaperNote[] {
  return PAPER.filter((n) => n.recordNo === recordNo)
}

/** A value as the table prints it: a list on one line, a table row as its cells, an empty box as "empty". */
export function show(value: unknown): string {
  const cells = (row: unknown): string => (typeof row === 'object' && row !== null ? Object.values(row).filter(Boolean).join(', ') : String(row))
  const text = Array.isArray(value) ? value.map(cells).join('; ') : String(value ?? '')
  return text || 'empty'
}
