// NEW IN WEEK 5. This file did not exist before.
//
// Run with:  npm test
// Streaming, from the bottom up: the event reader (sse.ts), the adapter's streamText with a fake
// Google, and streamModel's one new rule. No key and no network. Each test is headed by the rule
// it protects.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { STOPPED_MESSAGE, streamModel, type StreamDeps, type StreamLimits } from '../callModel.ts'
import { ProviderError, streamText, type Step } from '../gemini.ts'
import { createSseReader } from '../sse.ts'
import type { UsageRecord } from '../usage.ts'

/** One server-sent event, as Google writes it. */
const event = (data: Record<string, unknown>) => `event: ${data.event_type}\ndata: ${JSON.stringify(data)}\n\n`
const DONE = 'event: done\ndata: [DONE]\n\n'
const usage = { total_input_tokens: 1200, total_output_tokens: 40, total_thought_tokens: 10, total_tokens: 1250 }

/** A whole answer as Google streams it: a thought step first, then the answer in two pieces. */
const ANSWER = [
  event({ event_type: 'interaction.created', interaction: { status: 'in_progress' } }),
  event({ event_type: 'step.start', index: 0, step: { type: 'thought' } }),
  event({ event_type: 'step.delta', index: 0, delta: { type: 'thought_signature', signature: 'abc' } }),
  event({ event_type: 'step.stop', index: 0 }),
  event({ event_type: 'step.start', index: 1, step: { type: 'model_output' } }),
  event({ event_type: 'step.delta', index: 1, delta: { type: 'text', text: 'The form lists ' } }),
  event({ event_type: 'step.delta', index: 1, delta: { type: 'text', text: '"pulse 76".' } }),
  event({ event_type: 'step.stop', index: 1 }),
  event({ event_type: 'interaction.completed', interaction: { status: 'completed', usage } }),
  DONE,
]

/**
 * A fake Google that streams the given chunks. With `hang`, the stream stays open after them and
 * never sends another byte, the way a stalled connection looks.
 */
function google(chunks: string[], { status = 200, hang = false } = {}) {
  const seen: { body?: Record<string, unknown> } = {}
  const fetchFn = (async (_url: string, init: RequestInit) => {
    seen.body = JSON.parse(String(init.body)) as Record<string, unknown>
    if (status !== 200) return new Response('{"error":"busy"}', { status })
    const bytes = chunks.map((c) => new TextEncoder().encode(c))
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        const next = bytes.shift()
        if (next) controller.enqueue(next)
        else if (!hang) controller.close()
        else return new Promise(() => {}) // never resolves: nothing more arrives
      },
    })
    return new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } })
  }) as unknown as typeof fetch
  return { seen, fetchFn }
}

const question: Step[] = [{ type: 'user_input', content: [{ type: 'text', text: 'What is his pulse?' }] }]

// ── The event reader ─────────────────────────────────────────────────────────────────────────────

// Rule: whole events come out with their name and data; comments and blocks without data do not.
test('the reader turns blocks into events and skips comments', () => {
  const reader = createSseReader()
  const events = reader.push(': a comment\n\nevent: step.delta\ndata: {"a":1}\n\nevent: empty\n\n' + DONE)
  assert.deepEqual(events, [
    { event: 'step.delta', data: '{"a":1}' },
    { event: 'done', data: '[DONE]' },
  ])
})

// Rule: the network may cut the stream anywhere, even inside a line or between \r and \n. Fed one
// character at a time, the reader gives exactly the events it gives for the whole text.
test('the reader gives the same events however the stream is cut', () => {
  const whole = ANSWER.join('').replace(/\n/g, '\r\n')
  const all = createSseReader()
  const expected = [...all.push(whole), ...all.end()]
  const reader = createSseReader()
  const pieces: ReturnType<typeof reader.push> = []
  for (const ch of whole) pieces.push(...reader.push(ch))
  pieces.push(...reader.end())
  assert.equal(expected.length, ANSWER.length)
  assert.deepEqual(pieces, expected)
})

// Rule: a last block with no empty line after it is still read when the stream closes.
test('the reader reads a last block that has no empty line after it', () => {
  const reader = createSseReader()
  assert.deepEqual(reader.push('data: last'), [])
  assert.deepEqual(reader.end(), [{ event: '', data: 'last' }])
})

// ── streamText ───────────────────────────────────────────────────────────────────────────────────

// Rule: the request asks for a stream, keeps nothing on Google's side and carries the whole
// conversation. Only the model_output step's text is handed on, never the thought step, and the
// usage comes from interaction.completed with the thinking added into tokens out.
test('streamText hands on the answer piece by piece and returns the whole text and usage', async () => {
  const { seen, fetchFn } = google(ANSWER)
  const pieces: string[] = []
  const result = await streamText({ apiKey: 'k', system: 's', input: question, onText: (p) => pieces.push(p), fetchFn })
  assert.equal(seen.body!.stream, true)
  assert.equal(seen.body!.store, false)
  assert.deepEqual(seen.body!.input, question)
  assert.deepEqual(pieces, ['The form lists ', '"pulse 76".'])
  assert.equal(result.text, 'The form lists "pulse 76".')
  assert.deepEqual(result.usage, { inputTokens: 1200, outputTokens: 50, thoughtTokens: 10, totalTokens: 1250 })
})

// Rule: a refusal before the stream starts is a ProviderError with Google's status, like generateText.
test('streamText turns a status before the stream into a ProviderError', async () => {
  const { fetchFn } = google([], { status: 503 })
  await assert.rejects(streamText({ apiKey: 'k', system: 's', input: question, onText: () => {}, fetchFn }), (e: ProviderError) => e.status === 503)
})

// Rule: an error event in the middle of the stream stops it with a ProviderError, after the pieces
// that came before it were handed on.
test('an error event in the stream is a ProviderError, after the pieces before it', async () => {
  const { fetchFn } = google([...ANSWER.slice(0, 6), event({ event_type: 'error', error: { code: 503, message: 'overloaded' } })])
  const pieces: string[] = []
  await assert.rejects(streamText({ apiKey: 'k', system: 's', input: question, onText: (p) => pieces.push(p), fetchFn }), (e: ProviderError) => e.status === 503)
  assert.deepEqual(pieces, ['The form lists '])
})

// Rule: two time limits. No text by the first limit is a 504 that names the wait for the first
// piece; text that stops before the end is a 504 at the total limit.
test('the first-piece limit and the total limit each end a stalled stream with a 504', async () => {
  const silent = google(ANSWER.slice(0, 2), { hang: true })
  await assert.rejects(
    streamText({ apiKey: 'k', system: 's', input: question, onText: () => {}, firstPieceMs: 30, totalMs: 1000, fetchFn: silent.fetchFn }),
    (e: ProviderError) => e.status === 504 && /No text arrived/.test(e.message),
  )
  const stalls = google(ANSWER.slice(0, 6), { hang: true })
  const pieces: string[] = []
  await assert.rejects(
    streamText({ apiKey: 'k', system: 's', input: question, onText: (p) => pieces.push(p), firstPieceMs: 1000, totalMs: 60, fetchFn: stalls.fetchFn }),
    (e: ProviderError) => e.status === 504 && /longer than/.test(e.message),
  )
  assert.deepEqual(pieces, ['The form lists '])
})

// Rule: a stream that closes without "completed" did not finish, however much text it carried.
test('a stream that closes before completed is a failure, not an answer', async () => {
  const { fetchFn } = google(ANSWER.slice(0, 7))
  await assert.rejects(streamText({ apiKey: 'k', system: 's', input: question, onText: () => {}, fetchFn }), (e: ProviderError) => e.status === 0)
})

// ── streamModel ──────────────────────────────────────────────────────────────────────────────────

const LIMITS: StreamLimits = { maxOutputTokens: 600, firstPieceMs: 15_000, totalMs: 45_000, maxAttempts: 3, firstPauseMs: 1000, jitterMs: 500 }
const answered = { text: 'The form lists "pulse 76".', usage: { inputTokens: 1200, outputTokens: 50, totalTokens: 1250 } }
function deps(stream: StreamDeps['stream']) {
  const records: UsageRecord[] = []
  const d: StreamDeps = { apiKey: 'k', model: 'test-model', stream, record: (r) => records.push(r), retry: { sleep: async () => {}, random: () => 0 } }
  return { d, records }
}

// Rule: before the first piece, Week 3's rules hold. A 503 is retried, and the call leaves one
// usage row that says how many attempts it took.
test('streamModel retries a failure that comes before the first piece', async () => {
  let calls = 0
  const { d, records } = deps(async (_k, _m, _s, _i, _l, onText) => {
    calls++
    if (calls === 1) throw new ProviderError(503, 'overloaded')
    onText('The form lists ')
    onText('"pulse 76".')
    return answered
  })
  const pieces: string[] = []
  const result = await streamModel('Ask about this patient', 'system', question, LIMITS, (p) => pieces.push(p), d)
  assert.equal(result.ok, true)
  assert.equal(result.attempts, 2)
  assert.deepEqual(pieces, ['The form lists ', '"pulse 76".'])
  assert.equal(records.length, 1)
  assert.equal(records[0].outcome, 'success')
  assert.equal(records[0].attempts, 2)
})

// Rule: after the first piece there is no retry. A retry would show the answer starting over under
// the half already on screen. The nurse gets the stopped message, and the call leaves one row.
test('streamModel does not retry once a piece has been shown', async () => {
  let calls = 0
  const { d, records } = deps(async (_k, _m, _s, _i, _l, onText) => {
    calls++
    onText('The form lists ')
    throw new ProviderError(503, 'overloaded')
  })
  const result = await streamModel('Ask about this patient', 'system', question, LIMITS, () => {}, d)
  assert.equal(calls, 1)
  assert.equal(result.ok, false)
  if (result.ok) return
  assert.equal(result.stopped, true)
  assert.equal(result.error, STOPPED_MESSAGE)
  assert.equal(records.length, 1)
  assert.equal(records[0].outcome, 'provider_error')
})
