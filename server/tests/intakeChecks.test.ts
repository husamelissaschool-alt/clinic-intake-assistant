// NEW IN WEEK 4. This file did not exist before.
//
// Run with:  npm test
// The four checks of slide 28, one rule per test. No model, no key, no network: the checks are
// ordinary code, and that is the point of them.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { toPatients } from '../../src/lib/format.ts'
import type { PatientRow } from '../../src/lib/types.ts'
import { formText } from '../formText.ts'
import { checkAllowedValues, checkAnswer, checkSize, checkSource, parseShape } from '../intakeChecks.ts'
import type { IntakeAnswer } from '../intakeSchema.ts'

/** One fictional patient: a cough, one inhaler, the "no known allergies" box ticked. */
export const row: PatientRow = {
  id: 'p1', record_no: '000-001', first_name: 'Nadia', middle_initial: '', last_name: 'Farouk',
  date_of_birth: '1980-01-01', sex: 'Female', phone: '555-0100', email: 'test@example.com', language: 'English',
  emergency_contact: { name: 'Someone Close', relation: 'Friend', phone: '555-0101' },
  insurance: { company: 'Example Plan', plan: 'Basic', member_id: 'MEMBER-123', group_no: 'GRP-1' },
  intake_forms: [{
    visit_date: '2027-01-19', arrived_at: '09:00', signed_at: '08:55', reason: 'Cough for a week, worse at night.', started: 'A week ago',
    pain_score: 2, symptoms: ['Cough'], conditions: [], medications: [{ name: 'Albuterol inhaler', dose: '2 puffs', frequency: 'As needed', note: 'Using it more' }],
    allergies: [], no_known_allergies: true, blood_thinner: 'No', tobacco: 'Never', notes: '', preferred_times: '',
  }],
}
export const patient = toPatients([row])[0]
export const text = formText(patient)

/** An answer that is right in every way. The tests below break one thing at a time. */
export const good: IntakeAnswer = {
  reason_for_visit: 'Cough for a week, worse at night.',
  symptoms: ['Cough'],
  medications: [{ name: 'Albuterol inhaler', dose: '2 puffs', note: 'Using it more' }],
  allergies: [],
  urgency_reason: 'The form reports a cough "for a week, worse at night" and an inhaler in use.',
  urgency: 'soon',
}

// Rule: the shape check accepts valid JSON with every required field of the right type, and
// nothing else. Prose, a missing field or a list where a string belongs are all "no shape".
test('the shape: valid JSON with the six fields passes, anything else is null', () => {
  assert.deepEqual(parseShape(JSON.stringify(good)), good)
  assert.equal(parseShape('urgency: soon\nreason: a cough.'), null)
  assert.equal(parseShape('not json at all'), null)
  const { allergies: _dropped, ...missingField } = good
  assert.equal(parseShape(JSON.stringify(missingField)), null)
  assert.equal(parseShape(JSON.stringify({ ...good, symptoms: 'Cough' })), null)
  assert.equal(parseShape(JSON.stringify({ ...good, medications: [{ name: 7, dose: null, note: null }] })), null)
  // null is an honest way to be empty, and it passes.
  assert.ok(parseShape(JSON.stringify({ ...good, allergies: null, symptoms: null, reason_for_visit: null })))
})

// Rule: the label is one of three words, spelled exactly. The schema's enum should make this
// impossible; the check exists because a provider can change.
test('the allowed values: only urgent, soon and routine, spelled exactly', () => {
  assert.equal(checkAllowedValues(good), null)
  assert.equal(checkAllowedValues({ ...good, urgency: 'routine' }), null)
  assert.match(checkAllowedValues({ ...good, urgency: 'Urgent' as 'urgent' })!, /not one of/)
  assert.match(checkAllowedValues({ ...good, urgency: 'emergency' as 'urgent' })!, /emergency/)
})

// Rule: every medication, allergy and symptom in the answer appears in the form text that was sent.
// A name the form does not mention was invented, and the clause names it.
test('the source: a medication, allergy or symptom not on the form is caught by name', () => {
  assert.equal(checkSource(good, text), null)
  assert.equal(checkSource({ ...good, medications: [{ name: 'albuterol INHALER', dose: null, note: null }] }, text), null) // case does not matter
  assert.match(checkSource({ ...good, medications: [{ name: 'Metformin', dose: '500 mg', note: null }] }, text)!, /medication.*Metformin/)
  assert.match(checkSource({ ...good, allergies: [{ name: 'Penicillin', reaction: null }] }, text)!, /allergy.*Penicillin/)
  assert.match(checkSource({ ...good, symptoms: ['Fever'] }, text)!, /symptom.*Fever/)
})

// Rule: the reason is one sentence, and no list is longer than the form could support.
test('the size: one sentence, and no list longer than the form', () => {
  assert.equal(checkSize(good, patient), null)
  // A period inside a quotation does not end the sentence.
  assert.equal(checkSize({ ...good, urgency_reason: 'The form says "Using it more." about the inhaler.' }, patient), null)
  assert.match(checkSize({ ...good, urgency_reason: 'The form reports a cough. It also reports an inhaler.' }, patient)!, /one sentence/)
  assert.match(checkSize({ ...good, urgency_reason: '' }, patient)!, /empty/)
  const twoMeds = [...good.medications!, { name: 'Albuterol inhaler', dose: null, note: null }]
  assert.match(checkSize({ ...good, medications: twoMeds }, patient)!, /more medications/)
  assert.match(checkSize({ ...good, allergies: [{ name: 'Albuterol inhaler', reaction: null }] }, patient)!, /more allergies/)
  assert.match(checkSize({ ...good, symptoms: ['Cough', 'Cough'] }, patient)!, /more symptoms/)
})

// Rule: the checks run in order and the first failure names itself; when all pass, the label is returned.
test('checkAnswer names the first failing check, or returns the label', () => {
  assert.deepEqual(checkAnswer(good, patient, text), { ok: true, urgency: 'soon' })
  const result = checkAnswer({ ...good, urgency: 'maybe' as 'soon', medications: [{ name: 'Metformin', dose: null, note: null }] }, patient, text)
  assert.equal(result.ok, false)
  assert.match((result as { reason: string }).reason, /maybe/) // the allowed-values check comes first
})
