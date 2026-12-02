// NEW IN WEEK 3. This file did not exist in the baseline.
//
// Run with:  npm test
// The Test connection button, with a fake model. Each test is headed by the rule it protects.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ProviderError } from '../gemini.ts'
import { LIMITS, TEST_INPUT, TEST_INSTRUCTION, testConnection, type Deps } from '../testConnection.ts'
import type { UsageRecord } from '../usage.ts'

const usage = { inputTokens: 9, outputTokens: 3, totalTokens: 12 }
const working: Deps = {
  apiKey: 'test-key',
  model: 'test-model',
  generate: async () => ({ text: 'OK', usage }),
  record: () => {},
  retry: { sleep: async () => {}, random: () => 0 },
}

// Rule: without a key there is no call. The message says what to do in the panel the person is looking at.
test('without a key, says to save one first and does not call the model', async () => {
  let calls = 0
  const result = await testConnection({ ...working, apiKey: undefined, generate: async () => { calls++; return { text: 'OK', usage } } })
  assert.equal(result.status, 503)
  assert.match(String(result.body.error), /save/i)
  assert.equal(calls, 0)
})

// Rule: a working connection reports the model name and the numbers, never the model's text.
// The request is the tiny one from testConnection.ts, with its own small output cap.
test('reports the model, the tokens, the seconds and the attempts', async () => {
  const seen: unknown[] = []
  const result = await testConnection({ ...working, generate: async (...args) => { seen.push(...args); return { text: 'OK', usage } } })
  assert.equal(result.status, 200)
  assert.deepEqual(seen, ['test-key', 'test-model', TEST_INSTRUCTION, TEST_INPUT, LIMITS])
  assert.equal(LIMITS.maxOutputTokens, 200)
  const { seconds, ...rest } = result.body
  assert.deepEqual(rest, { model: 'test-model', usage, attempts: 1 })
  assert.equal(typeof seconds, 'number')
  assert.ok(!JSON.stringify(result.body).includes('"OK"'))
})

// Rule: a test call is recorded like any other call, under its own feature name.
test('records a usage row with the feature "Test connection"', async () => {
  const rows: UsageRecord[] = []
  await testConnection({ ...working, record: (row) => rows.push(row) })
  assert.equal(rows.length, 1)
  assert.equal(rows[0].feature, 'Test connection')
  assert.equal(rows[0].outcome, 'success')
  assert.equal(rows[0].inputTokens, 9)
})

// Rule: the failures map to the same plain messages as Summarize. A wrong model name is the one a
// student is most likely to type, so the message names it and points at Settings.
test('an unknown model is reported with its name and is not retried', async () => {
  let calls = 0
  const result = await testConnection({ ...working, generate: async () => { calls++; throw new ProviderError(404, 'models/test-model is not found') } })
  assert.equal(calls, 1)
  assert.equal(result.status, 404)
  assert.match(String(result.body.error), /test-model/)
  assert.match(String(result.body.error), /Settings/)
})
