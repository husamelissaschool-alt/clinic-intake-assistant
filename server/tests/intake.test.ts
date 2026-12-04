// NEW IN WEEK 4. This file did not exist before.
//
// Run with:  npm test
// The Structured intake handler with a fake model: the three endings of slide 27, the usage row,
// and the three teaching versions. Each test is headed by the rule it protects.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { intake, MESSAGES, type Deps } from '../intake.ts'
import { INTAKE_SCHEMA } from '../intakeSchema.ts'
import { readPrompt } from '../urgencyVersions.ts'
import type { UsageRecord } from '../usage.ts'
import { good, patient, text } from './intakeChecks.test.ts'

const usage = { inputTokens: 900, outputTokens: 120, totalTokens: 1020, thoughtTokens: 60 }
/** A model that answers the good JSON, instantly. */
const answers = (body: unknown) => async () => ({ text: JSON.stringify(body), usage })
const working: Deps = {
  findPatient: (id) => (id === 'p1' ? patient : undefined),
  apiKey: 'test-key',
  model: 'test-model',
  version: 4,
  generate: answers(good),
  record: () => {},
  retry: { sleep: async () => {}, random: () => 0 },
}

// Rule: a well-formed answer passes the four checks and produces the flag, with its reason, and
// the fields the card shows. The reply carries the numbers from callModel.
test('a well-formed answer produces the fields and the flag', async () => {
  const result = await intake({ patientId: 'p1' }, working)
  assert.equal(result.status, 200)
  assert.deepEqual(result.body.flag, { urgency: 'soon', reason: good.urgency_reason })
  assert.deepEqual(result.body.intake, {
    reason_for_visit: good.reason_for_visit, symptoms: good.symptoms, medications: good.medications, allergies: good.allergies,
  })
  assert.equal(result.body.unchecked, undefined)
  assert.deepEqual(result.body.usage, usage)
  assert.equal(result.body.attempts, 1)
})

// Rule: text that is not JSON for the schema produces the plain message and nothing from the model.
test('an answer that is not JSON shows nothing from the model', async () => {
  const result = await intake({ patientId: 'p1' }, { ...working, generate: async () => ({ text: 'urgency: urgent\nreason: because.', usage }) })
  assert.equal(result.status, 502)
  assert.equal(result.body.error, MESSAGES.wrongShape)
  assert.ok(!('intake' in result.body) && !('flag' in result.body))
  assert.ok(!JSON.stringify(result.body).includes('because'))
})

// Rule: an answer that names a medication not on the form is shown without the flag, and the
// sentence says what could not be checked.
test('a medication not on the form: the fields are shown, the flag is not', async () => {
  const invented = { ...good, medications: [{ name: 'Metformin', dose: '500 mg', note: null }] }
  const result = await intake({ patientId: 'p1' }, { ...working, generate: answers(invented) })
  assert.equal(result.status, 200)
  assert.equal(result.body.flag, null)
  assert.match(String(result.body.unchecked), /Metformin/)
  assert.match(String(result.body.unchecked), /Read the form as usual/)
  assert.ok(result.body.intake) // what we can show, we show
})

// Rule: a label outside the three words never reaches the page as a flag.
test('a label outside the three words is refused', async () => {
  const result = await intake({ patientId: 'p1' }, { ...working, generate: answers({ ...good, urgency: 'emergency' }) })
  assert.equal(result.body.flag, null)
  assert.match(String(result.body.unchecked), /emergency/)
})

// Rule: null is an honest way to be empty. It passes the checks and reaches the page as null, which
// the card shows as "not stated on the form". An empty list with the box ticked is a different thing.
test('null allergies pass through as null, for the card to say "not stated on the form"', async () => {
  const result = await intake({ patientId: 'p1' }, { ...working, generate: answers({ ...good, allergies: null, symptoms: null }) })
  assert.equal(result.status, 200)
  assert.ok(result.body.flag)
  assert.equal((result.body.intake as { allergies: unknown }).allergies, null)
  assert.equal((result.body.intake as { symptoms: unknown }).symptoms, null)
})

// Rule: every call writes one usage row with its feature name, and the row holds no prompt text,
// no form text and no key.
test('every call writes one usage row with its feature name and no text', async () => {
  const rows: UsageRecord[] = []
  await intake({ patientId: 'p1' }, { ...working, record: (r) => rows.push(r) })
  await intake({ patientId: 'p1' }, { ...working, version: 2, generate: async () => ({ text: 'urgency: soon\nreason: cough.', usage }), record: (r) => rows.push(r) })
  assert.equal(rows.length, 2)
  assert.equal(rows[0].feature, 'Structured intake')
  assert.equal(rows[1].feature, 'Urgency v2 few-shot')
  for (const row of rows) {
    const json = JSON.stringify(row)
    assert.ok(!json.includes('test-key'))
    assert.ok(!json.includes('Albuterol') && !json.includes('Cough'))
    assert.ok(!json.includes('front desk nurse')) // the prompt
    assert.deepEqual(Object.keys(row).sort(), ['at', 'attempts', 'feature', 'inputTokens', 'model', 'outcome', 'outputTokens', 'seconds'])
  }
})

// Rule: versions 1 to 3 return the model's text for a person to read, and no flag. Each sends its
// own prompt file and its own settings; only version 4 sends the schema.
test('versions 1 to 3 return text and no flag, each with its own prompt and settings', async () => {
  const seen: { system: string; limits: Record<string, unknown> }[] = []
  const spy: Deps['generate'] = async (_k, _m, system, _input, limits) => {
    seen.push({ system, limits: limits as unknown as Record<string, unknown> })
    return { text: 'reason: cough.\nurgency: soon', usage }
  }
  for (const version of [1, 2, 3] as const) {
    const result = await intake({ patientId: 'p1' }, { ...working, version, generate: spy })
    assert.equal(result.status, 200)
    assert.equal(result.body.version, version)
    assert.equal(result.body.text, 'reason: cough.\nurgency: soon')
    assert.ok(!('flag' in result.body) && !('intake' in result.body))
  }
  assert.equal(seen[0].system, readPrompt(1))
  assert.equal(seen[2].system, readPrompt(3))
  assert.equal(seen[0].limits.thinkingLevel, 'minimal')
  assert.equal(seen[2].limits.thinkingLevel, 'high')
  assert.equal(seen[2].limits.timeoutMs, 30_000)
  assert.ok(seen.every((s) => s.limits.responseSchema === undefined))
  // Version 4 sends the schema, and the form as the input, never inside the instructions.
  const v4: { limits?: Record<string, unknown>; input?: string } = {}
  await intake({ patientId: 'p1' }, { ...working, generate: async (_k, _m, system, input, limits) => { v4.limits = limits as unknown as Record<string, unknown>; v4.input = input; assert.equal(system, readPrompt(4)); return { text: JSON.stringify(good), usage } } })
  assert.equal(v4.limits!.responseSchema, INTAKE_SCHEMA)
  assert.equal(v4.input, text)
})

// Rule: the Week 2 rules still hold. Bad input, no key and an unknown patient never reach the model.
test('refuses bad input, no key and unknown patients without calling the model', async () => {
  let calls = 0
  const counting: Deps = { ...working, generate: async () => { calls++; return { text: JSON.stringify(good), usage } } }
  assert.equal((await intake({}, counting)).status, 400)
  assert.equal((await intake({ patientId: 'p1' }, { ...counting, apiKey: undefined })).status, 503)
  assert.equal((await intake({ patientId: 'nobody' }, counting)).status, 404)
  assert.equal(calls, 0)
})
