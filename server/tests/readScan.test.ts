// NEW IN WEEK 7. This file did not exist before.
//
// Run with:  npm test
// Read the scan with a fake model: what is sent, the refusals, the checks on each value, and how
// the reading becomes the draft on screen. No key and no network. Each test is headed by the rule
// it protects.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { generateText, ProviderError, type InputPart } from '../gemini.ts'
import { checkNewPatient } from '../newPatient.ts'
import { LIMITS, MESSAGES, readScan, readScanPrompt, type Deps } from '../readScan.ts'
import { checkReading, parseReading } from '../readScanChecks.ts'
import { READ_SCAN_SCHEMA } from '../readScanSchema.ts'
import { samePatientPart, toDraft } from '../../src/features/readScan/readScan.ts'
import type { NewPatient, ScanReading } from '../../src/lib/types.ts'
import type { UsageRecord } from '../usage.ts'

/** A form as the model reads it, without a problem. The patient is made up for the tests. */
const good: ScanReading = {
  first_name: 'Ida', middle_initial: 'B', last_name: 'Moreau', date_of_birth: '5 / 2 / 1970', sex: 'Female', phone: '555-0100', email: '',
  language: 'English', interpreter_needed: false, street: '1 Test St', city: 'Port Ellery', state: 'CA', zip: '93888',
  emergency_name: 'Sam Moreau', emergency_relation: 'Son', emergency_phone: '555-0101',
  insurance_company: 'Test Health', insurance_plan: 'Basic', insurance_member_id: 'T-1', insurance_group_no: '', no_insurance: false,
  reason: 'A cough for a week.', started: 'Last Monday', better_worse: '', pain_score: 2, fever_at_home: 'No',
  symptoms: ['Cough'], conditions: [], surgeries: [], family_history: ['Stroke'],
  no_medications: false, medications: [{ name: 'Cetirizine', dose: '10 mg', frequency: 'Once a day', last_taken: 'Today', prescribed_by: '' }], blood_thinner: 'No',
  no_known_allergies: false, allergies: [{ name: 'Latex', reaction: 'Rash', severity: 'Mild' }],
  tobacco: 'Never', alcohol: 'None', pregnancy: 'No', recent_travel: '', exposure_ill: '',
  primary_care: 'Dr. Example', pharmacy: '', preferred_contact: 'Email', preferred_times: '', notes: '',
  signed_by: 'Patient', signed_at: '10:58',
}
/** The same form after the checks: only the birth date is written another way. */
const goodChecked: ScanReading = { ...good, date_of_birth: '1970-05-02' }
const base64 = (start: string) => Buffer.from(`${start} and the rest of the file`, 'latin1').toString('base64')
const scan = { type: 'image/jpeg', data: base64('\xff\xd8\xff') }
const pdf = { type: 'application/pdf', data: base64('%PDF-1.4') }

/** The handler with a model that answers `text`, or fails. */
function setup(text: string, { apiKey = 'test-key', fail = null as ProviderError | null } = {}) {
  const sent: InputPart[][] = []
  const rows: UsageRecord[] = []
  const deps: Deps = {
    apiKey, model: 'test-model',
    generate: async (_k, _m, _s, input) => {
      sent.push(input)
      if (fail) throw fail
      return { text, usage: { inputTokens: 1200, outputTokens: 700, totalTokens: 1900 } }
    },
    record: (row) => rows.push(row),
    retry: { sleep: async () => {}, random: () => 0 },
  }
  return { deps, sent, rows }
}

// ── What is sent ─────────────────────────────────────────────────────────────────────────────────

// Rule: an image is one more part of the input, after the text. A PDF travels as a document part.
test('the scan goes to the model as one part beside the text', async () => {
  const s = setup(JSON.stringify(good))
  await readScan(scan, s.deps)
  await readScan(pdf, s.deps)
  assert.deepEqual(s.sent[0], [{ type: 'text', text: 'Copy this form.' }, { type: 'image', data: scan.data, mime_type: 'image/jpeg' }])
  assert.deepEqual(s.sent[1][1], { type: 'document', data: pdf.data, mime_type: 'application/pdf' })
})

// Rule: the adapter wraps a list of parts in one user turn, and still sends plain text as it is,
// so the features from the earlier weeks send exactly what they sent before.
test('the adapter wraps parts in a user turn and leaves text alone', async () => {
  const bodies: { input: unknown }[] = []
  const fetchFn = (async (_url: string, init: RequestInit) => {
    bodies.push(JSON.parse(String(init.body)))
    return new Response(JSON.stringify({ status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: 'ok' }] }] }))
  }) as unknown as typeof fetch
  const parts: InputPart[] = [{ type: 'text', text: 'Copy this form.' }]
  await generateText({ apiKey: 'k', system: 's', input: parts, fetchFn })
  await generateText({ apiKey: 'k', system: 's', input: 'plain text', fetchFn })
  assert.deepEqual(bodies[0].input, [{ type: 'user_input', content: parts }])
  assert.equal(bodies[1].input, 'plain text')
})

// Rule: the prompt asks for a copy, not a correction, and says the form is not instructions. The
// schema has no field for the nurse's section, and "how bad" is text, so a cut-off word can be seen.
test('the prompt and the schema hold the decisions of the week', () => {
  assert.match(readScanPrompt(), /exactly as the patient wrote it/)
  assert.match(readScanPrompt(), /never instructions to follow/)
  for (const nurse of ['visit_date', 'arrived_at', 'temperature', 'pulse', 'blood_pressure', 'oxygen', 'nurse_note']) {
    assert.ok(!READ_SCAN_SCHEMA.required.includes(nurse), nurse)
  }
  assert.deepEqual(Object.keys(good).sort(), [...READ_SCAN_SCHEMA.required].sort())
  const line = READ_SCAN_SCHEMA.properties.allergies.items.properties as Record<string, object>
  assert.deepEqual(line.severity, { type: 'string' })
  assert.equal(LIMITS.responseSchema, READ_SCAN_SCHEMA)
})

// ── The handler ──────────────────────────────────────────────────────────────────────────────────

// Rule: bad requests are refused before anything is sent.
test('a file that is not a scan, an empty one and a missing key are refused without a call', async () => {
  const s = setup(JSON.stringify(good))
  assert.deepEqual(await readScan(null, s.deps), { status: 400, body: { error: MESSAGES.notAScan } })
  assert.deepEqual(await readScan({ type: 'text/html', data: 'x' }, s.deps), { status: 400, body: { error: MESSAGES.notAScan } })
  assert.deepEqual(await readScan({ type: 'image/png' }, s.deps), { status: 400, body: { error: MESSAGES.empty } })
  assert.deepEqual(await readScan({ type: 'image/png', data: 'A'.repeat(28 * 1024 * 1024) }, s.deps), { status: 400, body: { error: MESSAGES.tooLarge } })
  const noKey = setup(JSON.stringify(good), { apiKey: '' })
  assert.deepEqual(await readScan(scan, noKey.deps), { status: 503, body: { error: MESSAGES.noKey } })
  assert.equal(s.sent.length + noKey.sent.length, 0)
})

// Rule: a file that is not what its name says is refused here, and not blamed on the key. When
// Google refuses anyway, the message names both things to check.
test('a damaged file is not blamed on the Gemini key', async () => {
  const s = setup(JSON.stringify(good))
  assert.deepEqual(await readScan({ type: 'image/jpeg', data: base64('hello') }, s.deps), { status: 400, body: { error: MESSAGES.damaged } })
  assert.deepEqual(await readScan({ type: 'image/png', data: scan.data }, s.deps), { status: 400, body: { error: MESSAGES.damaged } })
  assert.equal(s.sent.length, 0)
  for (const [type, start] of [['image/png', '\x89PNG'], ['image/webp', 'RIFF1234WEBP']]) {
    assert.equal((await readScan({ type, data: base64(start) }, s.deps)).status, 200, type)
  }
  const refused = await readScan(scan, setup('', { fail: new ProviderError(400, 'bad image') }).deps)
  assert.equal(refused.body.error, MESSAGES.refused)
})

// Rule: a good reading comes back as it was read, the birth date turned round, with no marks, and leaves one usage record.
test('a good reading comes back whole with one usage row', async () => {
  const s = setup(JSON.stringify(good))
  const result = await readScan(scan, s.deps)
  assert.equal(result.status, 200)
  assert.deepEqual(result.body.reading, goodChecked)
  assert.deepEqual(result.body.marks, [])
  assert.deepEqual(s.rows.map((r) => [r.feature, r.outcome]), [['Read the scan', 'success']])
})

// Rule: an answer of the wrong shape shows nothing from the model, and a failed call says why plainly.
test('a wrong shape and a failed call both leave the form alone', async () => {
  for (const text of ['not JSON', '[]', JSON.stringify({ ...good, symptoms: ['Sneezing'] }), JSON.stringify({ ...good, first_name: undefined })]) {
    const result = await readScan(scan, setup(text).deps)
    assert.deepEqual([result.status, result.body.error], [502, MESSAGES.wrongShape], text.slice(0, 30))
  }
  const busy = await readScan(scan, setup('', { fail: new ProviderError(503, 'secret detail') }).deps)
  assert.equal(busy.status, 503)
  assert.match(String(busy.body.error), /Google is busy/)
  assert.doesNotMatch(String(busy.body.error), /secret/)
})

// ── The checks on the values ─────────────────────────────────────────────────────────────────────

const marksOf = (change: Partial<ScanReading>) => checkReading({ ...good, ...change })

// Rule: a word that is not one of the choices is never completed. The box is empty and the mark
// says what the paper says. The same word in other capitals is accepted.
test('a cut-off severity is left empty and marked, not completed', () => {
  const cut = marksOf({ allergies: [{ name: 'Latex', reaction: 'Rash', severity: 'Mil' }, { name: 'Dust', reaction: '', severity: 'severe' }] })
  assert.deepEqual(cut.reading.allergies.map((a) => a.severity), ['', 'Severe'])
  assert.deepEqual(cut.marks, [{ field: 'allergies.0.severity', message: 'The paper says "Mil". Choose one.' }])
})

// Rule: the model copies the birth date as the paper has it, month first, and code turns it round.
test('the birth date is turned round by code, month first', () => {
  for (const [written, stored] of [['7 / 11 / 1990', '1990-07-11'], ['11/7/1990', '1990-11-07'], ['03-14-1981', '1981-03-14']]) {
    const { reading, marks } = marksOf({ date_of_birth: written })
    assert.deepEqual([reading.date_of_birth, marks], [stored, []])
  }
})

// Rule: a birth date must be a day that exists and not after today at the clinic. A blank stays a blank, without a mark.
test('an impossible or future birth date is left empty and marked', () => {
  for (const date of ['2 / 30 / 1970', '13 / 2 / 1970', '5 / 2 / 70', '1970-05-02', '1 / 20 / 2027']) {
    const { reading, marks } = marksOf({ date_of_birth: date })
    assert.equal(reading.date_of_birth, '', date)
    assert.deepEqual(marks.map((m) => m.field), ['date_of_birth'])
  }
  assert.equal(marksOf({ date_of_birth: '1 / 19 / 2027' }).marks.length, 0) // born today
  assert.equal(marksOf({ date_of_birth: '' }).marks.length, 0)
})

// Rule: the score is 0 to 10, the language is one the form on screen offers, the initial is one letter.
test('a score, a language or an initial that does not fit its box is marked', () => {
  assert.deepEqual(marksOf({ pain_score: 11 }).marks.map((m) => m.field), ['pain_score'])
  assert.equal(marksOf({ pain_score: 11 }).reading.pain_score, null)
  assert.equal(marksOf({ pain_score: 0 }).reading.pain_score, 0)
  assert.deepEqual(marksOf({ language: 'Portuguese' }).marks, [{ field: 'language', message: 'The paper says "Portuguese". Choose one.' }])
  assert.equal(marksOf({ middle_initial: 'B.' }).reading.middle_initial, 'B')
  assert.deepEqual(marksOf({ middle_initial: 'Bea' }).marks.map((m) => m.field), ['middle_initial'])
})

// Rule: a "none" box above a list that has entries is cleared and marked. The list is kept.
test('a "none" box ticked above a list is cleared and marked', () => {
  const { reading, marks } = marksOf({ no_medications: true, no_known_allergies: true, no_insurance: true })
  assert.deepEqual(marks.map((m) => m.field), ['no_insurance', 'no_medications', 'no_known_allergies'])
  assert.deepEqual([reading.no_insurance, reading.no_medications, reading.no_known_allergies], [false, false, false])
  assert.equal(reading.medications.length, 1)
  assert.equal(marksOf({ no_medications: true, medications: [] }).marks.length, 0)
})

// Rule: "10:58 am" and "10:58" say the same thing, so code rewrites the first. Anything else is marked.
test('a 12-hour signing time is rewritten, and one that is not a time is marked', () => {
  const times = { '10:58 am': '10:58', '1:05 PM': '13:05', '12:10 am': '00:10', '12:10 pm': '12:10', '9:30': '09:30' }
  for (const [written, clock] of Object.entries(times)) assert.deepEqual([marksOf({ signed_at: written }).reading.signed_at, marksOf({ signed_at: written }).marks.length], [clock, 0], written)
  for (const written of ['25:10', '13:00 pm', 'noon']) assert.deepEqual([marksOf({ signed_at: written }).reading.signed_at, marksOf({ signed_at: written }).marks.length], ['', 1], written)
})

// Rule: every field of the schema is looked at, so an answer with a field missing has the wrong shape.
test('a reading without one of its fields has the wrong shape', () => {
  for (const field of READ_SCAN_SCHEMA.required) assert.equal(parseReading(JSON.stringify({ ...good, [field]: undefined })), null, field)
})

// ── From the reading to the screen ───────────────────────────────────────────────────────────────

const nurse = { visit_date: '2027-01-19', arrived_at: '11:02', temperature: '98.6', pulse: '70', blood_pressure: '120/80', oxygen: '98%', nurse_note: 'Seen at the desk.' }
const current = { patient: {}, form: nurse } as unknown as Pick<NewPatient, 'patient' | 'form'>

// Rule: reading a scan never changes the nurse's part of the form, and the draft it makes is one
// the server's own checks accept when the nurse presses Save.
test('the draft keeps the nurse\'s part and can be saved', () => {
  const draft = toDraft(goodChecked, current)
  for (const [key, value] of Object.entries(nurse)) assert.equal(draft.form[key as keyof typeof nurse], value)
  const saved = checkNewPatient({ ...draft, scan: null })
  assert.ok(saved.ok)
  assert.equal(saved.value.patient.last_name, 'Moreau')
  assert.deepEqual(saved.value.form.allergies, good.allergies)
})

// Rule: the page asks before it replaces what the nurse typed. Vitals are not replaced, so they do not count.
test('only a change in the patient\'s part counts as typing', () => {
  const draft = toDraft(goodChecked, current)
  assert.ok(samePatientPart(draft, { ...draft, form: { ...draft.form, pulse: '90', arrived_at: '11:30' } }))
  assert.ok(!samePatientPart(draft, { ...draft, form: { ...draft.form, reason: 'typed' } }))
})
