// NEW IN WEEK 3. This file did not exist in the baseline.
//
// Run with:  npm test
// The retry flowchart, box by box. These tests hand withRetry() a fake sleep that records how long
// it was asked to wait instead of waiting, and a fixed random, so a test of a two-second pause
// finishes in a millisecond. Each test is headed by the rule it protects.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ProviderError } from '../gemini.ts'
import { isRetryable, pauseBefore, withRetry, type AttemptedError, type RetryLimits } from '../retry.ts'
import { outcomeLabel, totals, type UsageRecord } from '../usage.ts'

/** The limits every test uses: three attempts, pauses of 1 s and 2 s, up to 500 ms of jitter. */
const limits: RetryLimits = { maxAttempts: 3, firstPauseMs: 1000, jitterMs: 500 }

/** A sleep that writes down each wait instead of waiting. */
function recordingSleep() {
  const waits: number[] = []
  return { waits, sleep: async (ms: number) => { waits.push(ms) } }
}

/** A call that fails `failures` times with `status`, then succeeds. */
function failingThenOk(status: number, failures: number) {
  let calls = 0
  const call = async () => {
    calls++
    if (calls <= failures) throw new ProviderError(status, `attempt ${calls} failed`)
    return 'ok'
  }
  return { call, count: () => calls }
}

// Rule: the first question in the flowchart. Temporary failures (busy, overloaded, timeout, no
// network) may pass; a wrong key, an unknown model, a bad request and an unusable answer will not.
test('knows which failures are worth a retry', () => {
  for (const status of [0, 429, 500, 503, 504]) assert.ok(isRetryable(new ProviderError(status, '')), `${status} should be retried`)
  for (const status of [400, 401, 403, 404, 502]) assert.ok(!isRetryable(new ProviderError(status, '')), `${status} must not be retried`)
  assert.ok(!isRetryable(new Error('a bug in our own code')), 'only provider errors are retried')
})

// Rule: the pause grows with each attempt. One second before the second attempt, two before the
// third, plus a random amount up to the jitter.
test('the pause doubles before each attempt and adds jitter', () => {
  const none = () => 0
  const most = () => 0.999
  assert.equal(pauseBefore(2, limits, none), 1000)
  assert.equal(pauseBefore(3, limits, none), 2000)
  assert.equal(pauseBefore(4, limits, none), 4000)
  assert.equal(pauseBefore(2, limits, most), 1499)
})

// Rule: a busy answer is followed by a pause and the same request again. When the second attempt
// works, the caller gets the answer and the count, and the only sign of trouble is attempts = 2.
test('a 429 then a success takes two attempts and one pause', async () => {
  const { waits, sleep } = recordingSleep()
  const { call, count } = failingThenOk(429, 1)
  const result = await withRetry(call, limits, { sleep, random: () => 0 })
  assert.deepEqual(result, { value: 'ok', attempts: 2 })
  assert.equal(count(), 2)
  assert.deepEqual(waits, [1000])
})

// Rule: the second question in the flowchart. After the last allowed attempt there is no pause
// and no further call: the error is thrown, carrying the number of attempts made.
test('gives up after the maximum attempts, with the pauses 1 s and 2 s between them', async () => {
  const { waits, sleep } = recordingSleep()
  const { call, count } = failingThenOk(429, 99)
  await assert.rejects(withRetry(call, limits, { sleep, random: () => 0 }), (e: AttemptedError) => e instanceof ProviderError && (e as AttemptedError).attempts === 3)
  assert.equal(count(), 3)
  assert.deepEqual(waits, [1000, 2000])
})

// Rule: a failure that cannot pass is thrown at once. No pause, one attempt.
test('a refused key is thrown after one attempt with no pause', async () => {
  const { waits, sleep } = recordingSleep()
  const { call, count } = failingThenOk(401, 99)
  await assert.rejects(withRetry(call, limits, { sleep }), (e: AttemptedError) => e.attempts === 1)
  assert.equal(count(), 1)
  assert.deepEqual(waits, [])
})

// Rule: a timeout and a dropped connection are retried like a 429.
test('a timeout and a dropped connection are retried', async () => {
  for (const status of [504, 0]) {
    const { sleep } = recordingSleep()
    const { call, count } = failingThenOk(status, 2)
    const result = await withRetry(call, limits, { sleep })
    assert.equal(result.attempts, 3, `status ${status}`)
    assert.equal(count(), 3)
  }
})

// Rule: the usage panel's words for each outcome, and the totals it shows for a day.
test('outcome labels and daily totals', () => {
  assert.equal(outcomeLabel('success', 1), 'Success')
  assert.equal(outcomeLabel('success', 2), 'Success after a retry')
  assert.equal(outcomeLabel('success', 3), 'Success after 2 retries')
  assert.equal(outcomeLabel('busy', 3), 'Busy (429)')
  assert.equal(outcomeLabel('timed_out', 3), 'Timed out')
  const base = { at: '2027-01-19T09:00:00.000Z', feature: 'Summarize' as const, model: 'm', seconds: 1 }
  const rows: UsageRecord[] = [
    { ...base, inputTokens: 251, outputTokens: 172, attempts: 1, outcome: 'success' },
    { ...base, inputTokens: 238, outputTokens: 190, attempts: 2, outcome: 'success' },
    { ...base, inputTokens: 0, outputTokens: 0, attempts: 3, outcome: 'busy' },
    { ...base, feature: 'Test connection', inputTokens: 9, outputTokens: 3, attempts: 1, outcome: 'success' },
  ]
  assert.deepEqual(totals(rows), { calls: 4, inputTokens: 498, outputTokens: 365, failed: 1, retried: 2 })
})
