// NEW IN WEEK 4. This file did not exist before.
//
// Run with:  npm test
// The Intake review handler with a fake model: the three endings of slide 27, the usage row, and
// the three teaching versions. Each test is headed by the rule it protects.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MESSAGES, review, type Deps } from '../review.ts'
import { REVIEW_SCHEMA } from '../reviewSchema.ts'
import { readPrompt } from '../reviewVersions.ts'
import type { UsageRecord } from '../usage.ts'
import { good, text, visit } from './reviewFixture.ts'

const usage = { inputTokens: 900, outputTokens: 120, totalTokens: 1020, thoughtTokens: 60 }
/** A model that answers the good JSON, instantly. */
const answers = (body: unknown) => async () => ({ text: JSON.stringify(body), usage })
const working: Deps = {
  findVisit: (id) => (id === 7 ? visit : undefined),
  apiKey: 'test-key',
  model: 'test-model',
  version: 4,
  generate: answers(good),
  record: () => {},
  retry: { sleep: async () => {}, random: () => 0 },
}

// Rule: a well-formed answer passes the four checks and produces the flags and the label with its
// reason. The reply carries the numbers from callModel.
test('a well-formed answer produces the flags and the label', async () => {
  const result = await review({ formId: 7 }, working)
  assert.equal(result.status, 200)
  assert.deepEqual(result.body.label, { urgency: 'soon', reason: good.urgency_reason })
  assert.deepEqual(result.body.review, { flags: good.flags })
  assert.equal(result.body.unchecked, undefined)
  assert.deepEqual(result.body.usage, usage)
  assert.equal(result.body.attempts, 1)
})

// Rule: text that is not JSON for the schema produces the plain message and nothing from the model.
test('an answer that is not JSON shows nothing from the model', async () => {
  const result = await review({ formId: 7 }, { ...working, generate: async () => ({ text: 'urgency: urgent\nreason: because.', usage }) })
  assert.equal(result.status, 502)
  assert.equal(result.body.error, MESSAGES.wrongShape)
  assert.ok(!('review' in result.body) && !('label' in result.body))
  assert.ok(!JSON.stringify(result.body).includes('because'))
})

// Rule: an answer with a flag that quotes words not on the form is shown without the label, and
// the sentence says what could not be checked.
test('a flag that quotes words not on the form: the flags are shown, the label is not', async () => {
  const invented = { ...good, flags: [{ finding: 'The form lists metformin.', from_the_form: ['Metformin, 500 mg'] }] }
  const result = await review({ formId: 7 }, { ...working, generate: answers(invented) })
  assert.equal(result.status, 200)
  assert.equal(result.body.label, null)
  assert.match(String(result.body.unchecked), /Metformin, 500 mg/)
  assert.match(String(result.body.unchecked), /Read the form as usual/)
  assert.deepEqual(result.body.review, { flags: invented.flags }) // what we can show, we show, marked as unchecked
})

// Rule: a label outside the three words never reaches the page.
test('a label outside the three words is refused', async () => {
  const result = await review({ formId: 7 }, { ...working, generate: answers({ ...good, urgency: 'emergency' }) })
  assert.equal(result.body.label, null)
  assert.match(String(result.body.unchecked), /emergency/)
})

// Rule: both honest ways to be empty pass the checks and reach the page as they are, so the card
// can tell "nothing to flag" from "not enough on the form to review".
test('an empty list and null both pass, and reach the page as themselves', async () => {
  const none = await review({ formId: 7 }, { ...working, generate: answers({ ...good, flags: [] }) })
  assert.equal(none.status, 200)
  assert.ok(none.body.label)
  assert.deepEqual(none.body.review, { flags: [] })
  const blank = await review({ formId: 7 }, { ...working, generate: answers({ ...good, flags: null }) })
  assert.equal(blank.status, 200)
  assert.ok(blank.body.label)
  assert.deepEqual(blank.body.review, { flags: null })
})

// Rule: every call writes one usage row with its feature name, and the row holds no prompt text,
// no form text and no key.
test('every call writes one usage row with its feature name and no text', async () => {
  const rows: UsageRecord[] = []
  await review({ formId: 7 }, { ...working, record: (r) => rows.push(r) })
  await review({ formId: 7 }, { ...working, version: 2, generate: async () => ({ text: 'urgency: soon\nreason: cough.\nflags:\n- none', usage }), record: (r) => rows.push(r) })
  assert.equal(rows.length, 2)
  assert.equal(rows[0].feature, 'Intake review')
  assert.equal(rows[1].feature, 'Review v2 few-shot')
  for (const row of rows) {
    const json = JSON.stringify(row)
    assert.ok(!json.includes('test-key'))
    assert.ok(!json.includes('Albuterol') && !json.includes('Cough'))
    assert.ok(!json.includes('front desk nurse')) // the prompt
    assert.deepEqual(Object.keys(row).sort(), ['at', 'attempts', 'feature', 'inputTokens', 'model', 'outcome', 'outputTokens', 'seconds'])
  }
})

// Rule: versions 1 to 3 return the model's text for a person to read, and no label. Each sends its
// own prompt file and its own settings; only version 4 sends the schema.
test('versions 1 to 3 return text and no label, each with its own prompt and settings', async () => {
  const seen: { system: string; limits: Record<string, unknown> }[] = []
  const spy: Deps['generate'] = async (_k, _m, system, _input, limits) => {
    seen.push({ system, limits: limits as unknown as Record<string, unknown> })
    return { text: 'flags:\n- none\nreason: cough.\nurgency: soon', usage }
  }
  for (const version of [1, 2, 3] as const) {
    const result = await review({ formId: 7 }, { ...working, version, generate: spy })
    assert.equal(result.status, 200)
    assert.equal(result.body.version, version)
    assert.equal(result.body.text, 'flags:\n- none\nreason: cough.\nurgency: soon')
    assert.ok(!('label' in result.body) && !('review' in result.body))
  }
  assert.equal(seen[0].system, readPrompt(1))
  assert.equal(seen[2].system, readPrompt(3))
  assert.equal(seen[0].limits.thinkingLevel, 'minimal')
  assert.equal(seen[2].limits.thinkingLevel, 'high')
  assert.equal(seen[2].limits.timeoutMs, 30_000)
  assert.ok(seen.every((s) => s.limits.responseSchema === undefined))
  // Version 4 sends the schema, and the form as the input, never inside the instructions.
  const v4: { limits?: Record<string, unknown>; input?: string } = {}
  await review({ formId: 7 }, { ...working, generate: async (_k, _m, system, input, limits) => { v4.limits = limits as unknown as Record<string, unknown>; v4.input = input; assert.equal(system, readPrompt(4)); return { text: JSON.stringify(good), usage } } })
  assert.equal(v4.limits!.responseSchema, REVIEW_SCHEMA)
  assert.equal(v4.input, text)
})

// Rule: the Week 2 rules still hold. Bad input, no key and an unknown visit never reach the model.
test('refuses bad input, no key and unknown visits without calling the model', async () => {
  let calls = 0
  const counting: Deps = { ...working, generate: async () => { calls++; return { text: JSON.stringify(good), usage } } }
  assert.equal((await review({}, counting)).status, 400)
  assert.equal((await review({ formId: '7' }, counting)).status, 400)
  assert.equal((await review({ formId: 7 }, { ...counting, apiKey: undefined })).status, 503)
  assert.equal((await review({ formId: 99 }, counting)).status, 404)
  assert.equal(calls, 0)
})
