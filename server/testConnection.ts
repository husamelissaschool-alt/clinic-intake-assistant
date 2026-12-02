// NEW IN WEEK 3. This file did not exist in the baseline.
//
// The Test connection button in Settings. One small real call to the model, to prove three things
// before anyone relies on them: the key is accepted, the model name exists, and the provider
// answers. It has the same shape as summarize.ts, a handler with its dependencies handed in, so
// the tests can run it with a fake model.
import { callModel, type CallLimits } from './callModel.ts'
import type { Generated } from './gemini.ts'
import type { RetryDeps } from './retry.ts'
import type { UsageRecord } from './usage.ts'

/** The smallest useful request. The answer is thrown away; only the fact that it came matters. */
export const TEST_INSTRUCTION = 'You are checking that a connection works.'
export const TEST_INPUT = 'Reply with the single word OK.'

/** A test call may wait as long as a summary, but its answer is one word. */
export const LIMITS: CallLimits = {
  maxOutputTokens: 200, // one word, with room for a model that thinks before it answers
  timeoutMs: 10_000,
  maxAttempts: 3,
  firstPauseMs: 1000,
  jitterMs: 500,
}

export type Result = { status: number; body: Record<string, unknown> }

export type Deps = {
  apiKey: string | undefined
  model: string
  generate: (apiKey: string, model: string, system: string, input: string, limits: CallLimits) => Promise<Generated>
  record: (row: UsageRecord) => void
  retry?: RetryDeps
}

/** Makes one small call and reports what came back: the model, the tokens, the seconds, the attempts. */
export async function testConnection(deps: Deps): Promise<Result> {
  if (!deps.apiKey) {
    return { status: 503, body: { error: 'No Gemini key is saved yet. Paste one above and save it first.' } }
  }
  const call = await callModel('Test connection', TEST_INSTRUCTION, TEST_INPUT, LIMITS, {
    apiKey: deps.apiKey,
    model: deps.model,
    generate: deps.generate,
    record: deps.record,
    retry: deps.retry,
  })
  if (!call.ok) return { status: call.status, body: { error: call.error, attempts: call.attempts } }
  // The model's one word is not returned: the page needs the numbers, not the text.
  return { status: 200, body: { model: deps.model, usage: call.usage, seconds: call.seconds, attempts: call.attempts } }
}
