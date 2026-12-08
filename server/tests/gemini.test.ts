// NEW IN WEEK 4. This file did not exist before.
//
// Run with:  npm test
// The adapter's Week 4 request fields and the thinking tokens, with a fake fetch. The adapter's
// Week 2 and Week 3 tests stay in summarize.test.ts.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { generateText, ProviderError } from '../gemini.ts'

/** A fake provider that records the request body and answers with the given reply. */
function provider(reply: unknown) {
  const seen: { body?: Record<string, unknown> } = {}
  const fetchFn = (async (_url: string, init: RequestInit) => {
    seen.body = JSON.parse(String(init.body)) as Record<string, unknown>
    return new Response(JSON.stringify(reply), { status: 200 })
  }) as unknown as typeof fetch
  return { seen, fetchFn }
}
const answer = (text: string, usage: Record<string, number>) => ({
  steps: [{ type: 'model_output', content: [{ type: 'text', text }] }],
  usage,
})

// Rule: the thinking level goes in generation_config.thinking_level and the schema in
// response_format, with the field names from Google's documentation. Neither is sent when the
// feature did not ask for it, so the Week 2 and Week 3 requests are unchanged.
test('sends the thinking level and the schema with the documented field names, and only when asked', async () => {
  const schema = { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'] }
  const with4 = provider(answer('{"ok":true}', { total_input_tokens: 5, total_output_tokens: 3, total_tokens: 8 }))
  await generateText({ apiKey: 'k', system: 's', input: 'i', maxOutputTokens: 4000, thinkingLevel: 'high', responseSchema: schema, fetchFn: with4.fetchFn })
  assert.deepEqual(with4.seen.body!.generation_config, { max_output_tokens: 4000, thinking_level: 'high' })
  assert.deepEqual(with4.seen.body!.response_format, { type: 'text', mime_type: 'application/json', schema })

  const without = provider(answer('plain', { total_input_tokens: 5, total_output_tokens: 3, total_tokens: 8 }))
  await generateText({ apiKey: 'k', system: 's', input: 'i', fetchFn: without.fetchFn })
  assert.deepEqual(without.seen.body!.generation_config, { max_output_tokens: 1000 })
  assert.ok(!('response_format' in without.seen.body!))
})

// Rule: thinking tokens are billed as output, so they are added into outputTokens and also reported
// on their own. Without thinking, the counts are what the provider sent.
test('adds the thinking tokens into tokens out and reports them on their own', async () => {
  const thinking = provider(answer('x', { total_input_tokens: 100, total_output_tokens: 20, total_thought_tokens: 300, total_tokens: 420 }))
  const result = await generateText({ apiKey: 'k', system: 's', input: 'i', thinkingLevel: 'high', fetchFn: thinking.fetchFn })
  assert.deepEqual(result.usage, { inputTokens: 100, outputTokens: 320, thoughtTokens: 300, totalTokens: 420 })

  const plain = provider(answer('x', { total_input_tokens: 100, total_output_tokens: 20, total_tokens: 120 }))
  const flat = await generateText({ apiKey: 'k', system: 's', input: 'i', fetchFn: plain.fetchFn })
  assert.deepEqual(flat.usage, { inputTokens: 100, outputTokens: 20, thoughtTokens: 0, totalTokens: 120 })
})

// Rule: an answer the output cap cut off is no answer. Half a JSON object must never reach the checks.
test('an incomplete answer is an error, not half an answer', async () => {
  const cut = provider({ ...answer('{"flags": [{"finding": "The form', { total_input_tokens: 1, total_output_tokens: 4000, total_tokens: 4001 }), status: 'incomplete' })
  await assert.rejects(generateText({ apiKey: 'k', system: 's', input: 'i', fetchFn: cut.fetchFn }), (e: ProviderError) => e.status === 502 && /cut off/.test(e.message))
})
