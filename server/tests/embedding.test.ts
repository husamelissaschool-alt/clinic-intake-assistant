// NEW IN WEEK 6. This file did not exist before.
//
// Run with:  npm test
// The embedding call, with a fake provider: the request shape from Google's guide, the task
// written into the text, the vectors read back and checked for size; and embedModel's four rules
// for this second kind of call. Each test is headed by the rule it protects.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { embedModel, type EmbedDeps } from '../callModel.ts'
import { EMBEDDING_DIMENSIONS, EMBEDDING_MODEL, embeddingText, embedTexts, ProviderError } from '../gemini.ts'
import type { UsageRecord } from '../usage.ts'
import { fakeEmbed, vectorFor } from './rulesFixture.ts'

/** A fake provider that records the request and answers with the given reply. */
function provider(reply: unknown, status = 200) {
  const seen: { url?: string; headers?: Record<string, string>; body?: Record<string, unknown> } = {}
  const fetchFn = (async (url: string, init: RequestInit) => {
    seen.url = url
    seen.headers = init.headers as Record<string, string>
    seen.body = JSON.parse(String(init.body)) as Record<string, unknown>
    return new Response(JSON.stringify(reply), { status })
  }) as unknown as typeof fetch
  return { seen, fetchFn }
}
const vector = (n: number) => Array.from({ length: EMBEDDING_DIMENSIONS }, (_, i) => (i === 0 ? n : 0))

// Rule: the task is written into the text, in the two forms Google's guide gives, because this
// model takes no task-type field. A passage carries its title; a query does not.
test('the task is written into the text: a passage with its title, a query with the search task', () => {
  assert.equal(embeddingText('passage', { text: 'Warfarin makes bruising last longer.', title: 'Reference, Blood thinners' }), 'title: Reference, Blood thinners | text: Warfarin makes bruising last longer.')
  assert.equal(embeddingText('passage', { text: 'No title here.' }), 'title: none | text: No title here.')
  assert.equal(embeddingText('query', { text: 'Warfarin, Once a day, last taken Last night' }), 'task: search result | query: Warfarin, Once a day, last taken Last night')
})

// Rule: the batch endpoint is called for the embedding model, with the key in a header, one request
// per text, the vector size asked for, and each text wrapped as its own content so the vectors are
// not merged into one.
test('one request per text on the batch endpoint, key in a header, vector size asked for', async () => {
  const p = provider({ embeddings: [{ values: vector(1) }, { values: vector(2) }], usageMetadata: { promptTokenCount: 40 } })
  const result = await embedTexts({ apiKey: 'k', texts: [{ text: 'one', title: 'T' }, { text: 'two', title: 'T' }], kind: 'passage', fetchFn: p.fetchFn })
  assert.equal(p.seen.url, `https://generativelanguage.googleapis.com/v1beta/models/${EMBEDDING_MODEL}:batchEmbedContents`)
  assert.equal(p.seen.headers!['x-goog-api-key'], 'k')
  assert.ok(!p.seen.url!.includes('k=') && !p.seen.url!.includes('key'))
  const requests = p.seen.body!.requests as Record<string, unknown>[]
  assert.equal(requests.length, 2)
  assert.deepEqual(requests[0], { model: `models/${EMBEDDING_MODEL}`, content: { parts: [{ text: 'title: T | text: one' }] }, outputDimensionality: EMBEDDING_DIMENSIONS })
  assert.equal(result.vectors.length, 2)
  assert.equal(result.vectors[1][0], 2)
  assert.deepEqual(result.usage, { inputTokens: 40, outputTokens: 0, totalTokens: 40 })
})

// Rule: a vector of the wrong size, or the wrong number of vectors, is no answer: it could never be
// compared with the stored ones. A refused request keeps its status for retry.ts to judge.
test('wrong size or count is a 502; a provider status is kept', async () => {
  const short = provider({ embeddings: [{ values: [1, 2, 3] }] })
  await assert.rejects(embedTexts({ apiKey: 'k', texts: [{ text: 'a' }], kind: 'query', fetchFn: short.fetchFn }), (e: ProviderError) => e.status === 502 && /3 numbers/.test(e.message))
  const missing = provider({ embeddings: [{ values: vector(1) }] })
  await assert.rejects(embedTexts({ apiKey: 'k', texts: [{ text: 'a' }, { text: 'b' }], kind: 'query', fetchFn: missing.fetchFn }), (e: ProviderError) => e.status === 502)
  const busy = provider({ error: { message: 'quota' } }, 429)
  await assert.rejects(embedTexts({ apiKey: 'k', texts: [{ text: 'a' }], kind: 'query', fetchFn: busy.fetchFn }), (e: ProviderError) => e.status === 429)
})

const limits = { timeoutMs: 1000, maxAttempts: 3, firstPauseMs: 1000, jitterMs: 500 }
const deps = (rows: UsageRecord[], embed: EmbedDeps['embed'] = fakeEmbed): EmbedDeps => ({
  apiKey: 'test-key', model: EMBEDDING_MODEL, embed, record: (r) => rows.push(r), retry: { sleep: async () => {}, random: () => 0 },
})

// Rule: every embedding call writes one usage row with its feature name and the embedding model,
// tokens out 0, and no text: not a passage, not a form line, not the key.
test('embedModel writes one usage row per call with the feature name, the embedding model and no text', async () => {
  const rows: UsageRecord[] = []
  const result = await embedModel('Find rules', [{ text: 'Warfarin, Once a day' }, { text: 'Penicillin, Hives' }], 'query', limits, deps(rows))
  assert.ok(result.ok)
  assert.equal(result.vectors.length, 2)
  assert.deepEqual(result.vectors[0], vectorFor('Warfarin, Once a day'))
  assert.equal(rows.length, 1)
  assert.equal(rows[0].feature, 'Find rules')
  assert.equal(rows[0].model, EMBEDDING_MODEL)
  assert.equal(rows[0].outputTokens, 0)
  assert.equal(rows[0].outcome, 'success')
  const json = JSON.stringify(rows[0])
  assert.ok(!json.includes('Warfarin') && !json.includes('Penicillin') && !json.includes('test-key'))
})

// Rule: a 429 is retried and a 401 is not, as for every other call. A failure is a plain message
// and a failed row, never the provider's words.
test('embedModel retries a 429, never a 401, and fails plainly', async () => {
  let calls = 0
  const flaky: EmbedDeps['embed'] = async (key, model, texts, kind, l) => {
    calls++
    if (calls === 1) throw new ProviderError(429, 'secret quota detail')
    return fakeEmbed(key, model, texts, kind, l)
  }
  const rows: UsageRecord[] = []
  const retried = await embedModel('Index documents', [{ text: 'a' }], 'passage', limits, deps(rows, flaky))
  assert.ok(retried.ok && retried.attempts === 2)
  assert.equal(rows[0].attempts, 2)

  const refused = await embedModel('Index documents', [{ text: 'a' }], 'passage', limits, deps(rows, async () => { throw new ProviderError(401, 'secret') }))
  assert.ok(!refused.ok)
  assert.equal(refused.status, 401)
  assert.equal(refused.attempts, 1)
  assert.match(refused.error, /did not accept the Gemini key/)
  assert.ok(!refused.error.includes('secret'))
  assert.equal(rows[1].outcome, 'key_refused')
})
