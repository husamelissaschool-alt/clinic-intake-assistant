// NEW IN WEEK 8. This file did not exist before.
//
// Run with:  npm test
// The scoring itself is tested, because a wrong score is worse than no score: it looks like a fact.
// No key and no network. Each test is headed by the rule it protects.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { rangeOf } from '../../src/lib/ranges.ts'
import type { Patient, ScanReading } from '../../src/lib/types.ts'
import { PAPER } from '../paperKey.ts'
import { answerKey, matches, paperNotes, scoreReading } from '../scoreReading.ts'
import { CHANGES, runScans } from '../scoreScans.ts'
import { samplePatients } from '../scores.ts'
import { READ_SCAN_SCHEMA } from '../readScanSchema.ts'
import type { Result } from '../summarize.ts'

const patients = samplePatients()
const person = (recordNo: string) => patients.find((p) => p.record_no === recordNo)!
/** A reading with nothing wrong in it: the typed record itself. */
const perfect = (p: Patient): ScanReading => ({ ...answerKey(p, p.intake), no_insurance: p.insurance === null })
/** What the Read the scan handler returns for a reading. */
const answered = (reading: ScanReading): Result => ({ status: 200, body: { reading, marks: [], usage: { inputTokens: 1200, outputTokens: 800, totalTokens: 2000 }, seconds: 3, attempts: 1 } })
const quiet = { wait: async () => {}, print: () => {} }

// ── What counts as a match ───────────────────────────────────────────────────────────────────────

// Rule: capitals, extra spaces and a final period do not matter.
test('the same words match whatever their capitals, spaces and final period', () => {
  assert.ok(matches('  worse ON the stairs ', 'Worse on the stairs.'))
})

// Rule: empty, missing and null are all an empty box. Zero is not: a pain score of 0 is an answer.
test('an empty box is an empty box, and 0 is not empty', () => {
  assert.ok(matches('', null))
  assert.ok(matches(undefined, ''))
  assert.ok(matches([], ''))
  assert.ok(!matches(0, null))
})

// Rule: the order of ticked boxes and of table rows does not matter.
test('the order of ticks and of rows does not matter', () => {
  assert.ok(matches(['Cough', 'Fatigue'], ['Fatigue', 'Cough']))
  const rows = [{ what: 'Heart stent', year: '2018' }, { what: 'Right knee replacement', year: '2022' }]
  assert.ok(matches([rows[1], { year: '2018', what: 'Heart stent' }], rows))
})

// Rule: a table is one box, and one wrong cell makes it a miss. So is a missing row.
test('one wrong cell or one missing row makes the table a miss', () => {
  const rows = [{ name: 'Latex', reaction: 'Itching', severity: 'Mild' }]
  assert.ok(!matches([{ ...rows[0], severity: 'Severe' }], rows))
  assert.ok(!matches([], rows))
})

// Rule: everything else must be the same. These are real misses from December 13, 2026.
test('one letter, one accent or one word is a miss', () => {
  assert.ok(!matches('Lindquist', 'Lindqvist'))
  assert.ok(!matches('Césárea', 'Cesárea'))
  assert.ok(!matches('Saturday Sunday, two days ago', 'Sunday, two days ago'))
})

// ── The score ────────────────────────────────────────────────────────────────────────────────────

// Rule: 46 boxes on 12 forms. A perfect reading of the records scores every one.
test('a perfect reading scores 552 of 552', async () => {
  const { run, misses } = await runScans(patients, { ...quiet, read: async (p) => answered(perfect(p)) })
  assert.deepEqual([run.forms, run.matched, run.fields, run.paper, run.model], [12, 552, 552, 0, 0])
  assert.deepEqual(misses, [])
})

// Rule: every field the schema asks for is scored, except the one the record cannot answer.
test('every field of the schema is scored except no_insurance', () => {
  const scored = Object.keys(answerKey(patients[0], patients[0].intake))
  assert.deepEqual(Object.keys(READ_SCAN_SCHEMA.properties).filter((f) => !scored.includes(f)), ['no_insurance'])
})

// Rule: a reading with two known mistakes loses two, and says what was read.
test('two known mistakes lose two fields', () => {
  const grace = person('004-224')
  const score = scoreReading({ ...perfect(grace), last_name: 'Lindquist', tobacco: 'Former' }, answerKey(grace, grace.intake))
  assert.equal(score.matched, 44)
  assert.deepEqual(score.misses, [
    { field: 'last_name', record: 'Lindqvist', read: 'Lindquist', whose: 'model' },
    { field: 'tobacco', record: 'Never', read: 'Former', whose: 'model' },
  ])
})

// ── The paper's misses and the model's ───────────────────────────────────────────────────────────

// Rule: copying exactly what the paper shows is the best any model can do: 540 of 552, all 12 misses the paper's.
test('a perfect copy of the paper scores 540, and no miss is the model\'s', async () => {
  const copy = (p: Patient) => paperNotes(p.record_no).reduce<ScanReading>((r, n) => ({ ...r, [n.field]: n.shows }), perfect(p))
  const { run } = await runScans(patients, { ...quiet, read: async (p) => answered(copy(p)) })
  assert.deepEqual([run.matched, run.paper, run.model], [540, 12, 0])
})

// Rule: the paper excuses only what it really shows. A wrong allergy on a cut-off line is still the model's miss.
test('a wrong value in a box the paper cuts short is the model\'s miss', () => {
  const daniel = person('004-218')
  const read = { ...perfect(daniel), allergies: [{ name: 'Amoxicillin', reaction: 'Hives', severity: '' }] }
  assert.equal(scoreReading(read, answerKey(daniel, daniel.intake), paperNotes('004-218')).misses[0].whose, 'model')
})

// Rule: the paper's key names real forms and real fields, and only boxes where the paper and the record differ.
test('every line of the paper key names a real box that differs from the record', () => {
  for (const note of PAPER) {
    const p = person(note.recordNo)
    const key = answerKey(p, p.intake) as Record<string, unknown>
    assert.ok(note.field in key, note.field)
    assert.ok(!matches(note.shows, key[note.field]), `${note.recordNo} ${note.field}`)
  }
})

// ── A call that failed ───────────────────────────────────────────────────────────────────────────

// Rule: a failed call is named, and its form is left out of the matches and of the total.
test('a form whose call failed is left out and said plainly', async () => {
  const lines: string[] = []
  const { run } = await runScans(patients, {
    wait: async () => {}, print: (l) => lines.push(l),
    read: async (p) => (p.record_no === '004-223' ? { status: 503, body: { error: 'Google is busy right now. Wait a minute and try again.' } } : answered(perfect(p))),
  })
  assert.deepEqual([run.forms, run.matched, run.fields, run.cost.failed], [11, 506, 506, 1])
  assert.ok(lines.some((l) => l.includes('James Carter') && l.includes('NOT SCORED: Google is busy')))
  assert.ok(lines.includes('  11 of 12 forms scored. 1 left out, because the call failed.'))
})

// ── The comparison ───────────────────────────────────────────────────────────────────────────────

// Rule: a comparison changes its own copy. The schema behind the button stays as Week 7 wrote it.
test('the severity comparison does not touch the schema of Read the scan', () => {
  const severity = (schema: unknown) => (schema as { properties: { allergies: { items: { properties: { severity: object } } } } }).properties.allergies.items.properties.severity
  assert.deepEqual(severity(READ_SCAN_SCHEMA), { type: 'string' })
  assert.deepEqual(severity(CHANGES.severity.limits!.responseSchema), { type: 'string', enum: ['Mild', 'Moderate', 'Severe', ''] })
})

// Rule: runs with different totals are written one by one. A range would hide the failed call.
test('several runs are a range, unless a failed call made one of them smaller', () => {
  assert.equal(rangeOf([{ part: 534, total: 552 }, { part: 532, total: 552 }]), '532 to 534 of 552')
  assert.equal(rangeOf([{ part: 531, total: 552 }, { part: 531, total: 552 }]), '531 of 552')
  assert.equal(rangeOf([{ part: 531, total: 552 }, { part: 488, total: 506 }]), '531 of 552, 488 of 506')
})
