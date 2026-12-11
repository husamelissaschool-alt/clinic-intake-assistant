// NEW IN WEEK 6. This file did not exist before.
//
// Shared by the Week 6 tests: a stand-in embedder that needs no key and no network, and one
// fictional visit. Not a test file itself (its name does not end in .test.ts).
//
// The stand-in turns a text into a fixed vector from its characters, so the same text always gives
// the same vector, two different texts give different ones, and a text that shares its words with
// another lands closer to it than to a stranger. That is enough for tests of the index, the
// ranking and the handler. It is NOT an embedding model: nothing about meaning is in it.
import { toPatients } from '../../src/lib/format.ts'
import type { IntakeFormRow, PatientRow } from '../../src/lib/types.ts'
import type { EmbedDeps } from '../callModel.ts'
import { EMBEDDING_DIMENSIONS } from '../gemini.ts'
import type { Visit } from '../summarize.ts'

/** A fixed vector for a text: each word adds to a few of the numbers. Deterministic; length EMBEDDING_DIMENSIONS. */
export function vectorFor(text: string): number[] {
  const v = new Array<number>(EMBEDDING_DIMENSIONS).fill(0)
  for (const word of text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)) {
    let h = 7
    for (const ch of word) h = (h * 31 + ch.charCodeAt(0)) % 1_000_003
    v[h % EMBEDDING_DIMENSIONS] += 1
    v[(h * 7) % EMBEDDING_DIMENSIONS] += 0.5
  }
  const length = Math.sqrt(v.reduce((s, n) => s + n * n, 0)) || 1
  return v.map((n) => n / length)
}

/** The stand-in embedder, in the shape embedModel expects. The title is ignored: only the text counts. */
export const fakeEmbed: EmbedDeps['embed'] = async (_key, _model, texts) => ({
  vectors: texts.map((t) => vectorFor(t.text)),
  usage: { inputTokens: texts.length * 10, outputTokens: 0, totalTokens: texts.length * 10 },
})

/** One fictional visit: a penicillin allergy beside amoxicillin, and a note about a skipped pill. */
const form: IntakeFormRow = {
  id: 9, visit_date: '2027-01-19', arrived_at: '09:10',
  reason: 'Itchy all over since last night.', started: 'Last night', better_worse: '', pain_score: 1, fever_at_home: 'No',
  symptoms: ['Rash or skin change'], conditions: ['High blood pressure'], surgeries: [], family_history: [],
  medications: [
    { name: 'Amoxicillin', dose: '500 mg', frequency: 'Three times a day', last_taken: 'This morning', prescribed_by: 'Urgent care, Dr. Example' },
    { name: 'Losartan', dose: '50 mg', frequency: 'Once a day', last_taken: 'Skipped yesterday', prescribed_by: 'Dr. Regular' },
  ],
  no_medications: false, blood_thinner: 'No',
  allergies: [{ name: 'Penicillin', reaction: 'Hives as a child', severity: 'Moderate' }], no_known_allergies: false,
  tobacco: 'Never', alcohol: 'None', pregnancy: 'Does not apply', recent_travel: '', exposure_ill: '',
  preferred_times: 'Any time', notes: 'My pill ran low so I skipped a day.',
  temperature: '98.6 °F', pulse: '', blood_pressure: '', oxygen: '',
  nurse_note: '', signed_by: 'Patient', signed_at: '09:05', scan_file: null,
}
export const row: PatientRow = {
  id: 'p9', record_no: '000-009', first_name: 'Hana', middle_initial: '', last_name: 'Berg',
  date_of_birth: '1961-04-02', sex: 'Female', phone: '555-0109', email: '', language: 'English', interpreter_needed: false,
  address: { street: '', city: '', state: '', zip: '' },
  emergency_contact: { name: 'Someone Close', relation: 'Friend', phone: '555-0110' },
  insurance: null, primary_care: 'Dr. Regular', pharmacy: '', preferred_contact: 'Phone call',
  intake_forms: [form],
}
const patient = toPatients([row])[0]
export const visit: Visit = { patient, visit: patient.intake }

/** A form with nothing to query: no medications, no allergies, no note, both "none" boxes ticked. */
export const emptyVisit: Visit = (() => {
  const empty: PatientRow = {
    ...row, id: 'p10', record_no: '000-010', first_name: 'Kai', last_name: 'Nowak',
    intake_forms: [{ ...form, id: 10, medications: [], no_medications: true, allergies: [], no_known_allergies: true, notes: '' }],
  }
  const p = toPatients([empty])[0]
  return { patient: p, visit: p.intake }
})()
