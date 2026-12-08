// NEW IN WEEK 4. This file did not exist before.
//
// Run with:  npm test
// The four checks of slide 28, one rule per test. No model, no key, no network: the checks are
// ordinary code, and that is the point of them. The fixture (one visit, one good answer) is in
// reviewFixture.ts, shared with review.test.ts and prompts.test.ts.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkAllowedValues, checkAnswer, checkSize, checkSource, parseShape } from '../reviewChecks.ts'
import { good, text } from './reviewFixture.ts'

// Rule: the shape check accepts valid JSON with the three fields of the right type, and nothing
// else. Prose, a missing field, or a flag without its passages are all "no shape".
test('the shape: valid JSON with the three fields passes, anything else is null', () => {
  assert.deepEqual(parseShape(JSON.stringify(good)), good)
  assert.equal(parseShape('urgency: soon\nreason: a cough.'), null)
  assert.equal(parseShape('not json at all'), null)
  const { flags: _dropped, ...missingField } = good
  assert.equal(parseShape(JSON.stringify(missingField)), null)
  assert.equal(parseShape(JSON.stringify({ ...good, flags: 'none' })), null)
  assert.equal(parseShape(JSON.stringify({ ...good, flags: [{ finding: 'A sentence.' }] })), null)
  assert.equal(parseShape(JSON.stringify({ ...good, flags: [{ finding: 7, from_the_form: [] }] })), null)
  // Both honest ways to be empty pass: an empty list, and null.
  assert.ok(parseShape(JSON.stringify({ ...good, flags: [] })))
  assert.ok(parseShape(JSON.stringify({ ...good, flags: null })))
})

// Rule: the label is one of three words, spelled exactly. The schema's enum should make this
// impossible; the check exists because a provider can change.
test('the allowed values: only urgent, soon and routine, spelled exactly', () => {
  assert.equal(checkAllowedValues(good), null)
  assert.equal(checkAllowedValues({ ...good, urgency: 'routine' }), null)
  assert.match(checkAllowedValues({ ...good, urgency: 'Urgent' as 'urgent' })!, /not one of/)
  assert.match(checkAllowedValues({ ...good, urgency: 'emergency' as 'urgent' })!, /emergency/)
})

// Rule: every passage a flag rests on, and every passage the reason puts in quotation marks,
// appears in the form text that was sent. Words the form does not contain were invented, and the
// clause quotes them. Case, curly quotation marks and extra spaces do not matter; the words do.
test('the source: words that are not on the form are caught and quoted back', () => {
  assert.equal(checkSource(good, text), null)
  assert.equal(checkSource({ ...good, flags: [{ ...good.flags![0], from_the_form: ['ALBUTEROL, 2 puffs,  as needed'] }] }, text), null)
  assert.equal(checkSource({ ...good, urgency_reason: 'The form reports \u201cCough for a week.\u201d' }, text), null)
  assert.match(checkSource({ ...good, flags: [{ finding: 'A sentence.', from_the_form: ['Metformin, 500 mg'] }] }, text)!, /a flag quotes words that are not on the form \("Metformin, 500 mg"\)/)
  assert.match(checkSource({ ...good, urgency_reason: 'The form reports "chest pain since Monday".' }, text)!, /the reason quotes words that are not on the form \("chest pain since monday"\)/)
  assert.match(checkSource({ ...good, urgency_reason: 'The patient has had a cough for a week.' }, text)!, /the reason does not quote the form/)
  // null flags have nothing to check; the reason still must quote the form.
  assert.equal(checkSource({ ...good, flags: null }, text), null)
})

// Rule: the reason is one sentence, each flag is one sentence with one to three passages, and
// there are at most four flags. A period inside a quotation does not end the sentence.
test('the size: one sentence each, one to three passages per flag, at most four flags', () => {
  assert.equal(checkSize(good), null)
  assert.equal(checkSize({ ...good, urgency_reason: 'The form says "Cough for a week." about the visit.' }), null)
  assert.match(checkSize({ ...good, urgency_reason: 'The form reports a cough. It also reports an inhaler.' })!, /the reason is longer than one sentence/)
  assert.match(checkSize({ ...good, urgency_reason: '' })!, /the reason is empty/)
  const flag = good.flags![0]
  assert.match(checkSize({ ...good, flags: [flag, flag, flag, flag, flag] })!, /more than four flags/)
  assert.equal(checkSize({ ...good, flags: [flag, flag, flag, flag] }), null)
  assert.match(checkSize({ ...good, flags: [{ ...flag, finding: 'One sentence. And another.' }] })!, /a flag is longer than one sentence/)
  assert.match(checkSize({ ...good, flags: [{ ...flag, from_the_form: [] }] })!, /a flag has no quote from the form/)
  assert.match(checkSize({ ...good, flags: [{ ...flag, from_the_form: ['a', 'b', 'c', 'd'] }] })!, /more than three quotes/)
  assert.equal(checkSize({ ...good, flags: null }), null)
})

// Rule: the checks run in order and the first failure names itself; when all pass, the label is returned.
test('checkAnswer names the first failing check, or returns the label', () => {
  assert.deepEqual(checkAnswer(good, text), { ok: true, urgency: 'soon' })
  const result = checkAnswer({ ...good, urgency: 'maybe' as 'soon', flags: [{ finding: 'A sentence.', from_the_form: ['Metformin'] }] }, text)
  assert.equal(result.ok, false)
  assert.match((result as { reason: string }).reason, /maybe/) // the allowed-values check comes first
})
