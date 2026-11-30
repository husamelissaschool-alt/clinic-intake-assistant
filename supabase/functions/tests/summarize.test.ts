// NEW IN WEEK 2. This file did not exist in the baseline.
//
// Run with:  npm run test:functions
// These tests use a fake model, so they need no key, no network and no money.
// They run under Node (not Deno), which is why handler.ts and gemini.ts contain no Deno-only code.
// Each test is headed by the rule it protects, so a failing test tells you which rule broke.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { generateText, ProviderError } from '../_shared/gemini.ts'
import { MAX_FORM_CHARS, summarize, SYSTEM_INSTRUCTION } from '../summarize/handler.ts'

/** The usage numbers a real call might report. Every fake answer carries them. */
const usage = { inputTokens: 214, outputTokens: 58, totalTokens: 431 }
/** A model that always answers the same summary, instantly and for free. */
const fakeModel = async () => ({ text: 'A three line summary.', usage })

// Rule: the handler passes the server's instructions and the browser's text through unchanged,
// and returns exactly { summary, usage } and nothing else.
test('returns the summary and the token counts', async () => {
  const seen: string[] = []
  const result = await summarize({ formText: 'Reason for visit: cough.' }, async (system, input) => {
    seen.push(system, input)
    return fakeModel()
  })
  assert.equal(result.status, 200)
  assert.deepEqual(result.body, { summary: 'A three line summary.', usage })
  assert.deepEqual(seen, [SYSTEM_INSTRUCTION, 'Reason for visit: cough.'])
})

// Rule: bad input is refused with 400 before the model is called (job 2). `calls` proves it.
test('refuses missing, empty and oversized text without calling the model', async () => {
  let calls = 0
  const counting = async () => { calls++; return fakeModel() }
  for (const payload of [null, {}, { formText: 42 }, { formText: '   ' }, { formText: 'x'.repeat(MAX_FORM_CHARS + 1) }]) {
    assert.equal((await summarize(payload, counting)).status, 400)
  }
  assert.equal(calls, 0)
})

// Rule: the provider's own error text never reaches the browser, because it can contain the key.
// 429 maps to "busy"; everything else maps to 502 "unavailable".
test('hides provider errors from the browser', async () => {
  const busy = await summarize({ formText: 'x' }, async () => { throw new ProviderError(429, 'quota_exceeded for key AIza-secret') })
  assert.equal(busy.status, 429)
  const down = await summarize({ formText: 'x' }, async () => { throw new ProviderError(503, 'service_unavailable') })
  assert.equal(down.status, 502)
  assert.ok(!JSON.stringify([busy.body, down.body]).includes('AIza'))
})

// Rule: the adapter sends the key in a header (not in the URL), asks the provider not to store the
// exchange, and still finds the answer when a "thought" step comes before the model_output step.
// The fake fetch records the request so the test can inspect it.
test('the adapter sends the key in a header, turns storage off and finds the answer after a thought step', async () => {
  let request: { url: string; init: RequestInit } | undefined
  const fetchFn = (async (url: string, init: RequestInit) => {
    request = { url, init }
    return new Response(JSON.stringify({
      status: 'completed',
      steps: [{ type: 'thought', signature: 'abc' }, { type: 'model_output', content: [{ type: 'text', text: ' The answer. ' }] }],
      usage: { total_input_tokens: 8, total_output_tokens: 12, total_tokens: 197 },
    }), { status: 200 })
  }) as unknown as typeof fetch
  const result = await generateText({ apiKey: 'test-key', system: 'Be brief.', input: 'Hello', fetchFn })
  assert.deepEqual(result, { text: 'The answer.', usage: { inputTokens: 8, outputTokens: 12, totalTokens: 197 } })
  const body = JSON.parse(request!.init.body as string)
  assert.equal(request!.url, 'https://generativelanguage.googleapis.com/v1beta/interactions')
  assert.equal((request!.init.headers as Record<string, string>)['x-goog-api-key'], 'test-key')
  assert.equal(body.store, false)
  assert.equal(body.system_instruction, 'Be brief.')
  assert.ok(!request!.url.includes('test-key'))
})

// Rule: a failed HTTP call and an empty answer both become a ProviderError with a status the
// handler can map, instead of an undefined that would crash the function.
test('the adapter raises a ProviderError on a failed call and on an empty answer', async () => {
  const failing = (async () => new Response('{}', { status: 404 })) as unknown as typeof fetch
  await assert.rejects(generateText({ apiKey: 'k', system: 's', input: 'i', fetchFn: failing }), (e: ProviderError) => e.status === 404)
  const empty = (async () => new Response(JSON.stringify({ steps: [{ type: 'thought' }] }), { status: 200 })) as unknown as typeof fetch
  await assert.rejects(generateText({ apiKey: 'k', system: 's', input: 'i', fetchFn: empty }), (e: ProviderError) => e.status === 502)
})
