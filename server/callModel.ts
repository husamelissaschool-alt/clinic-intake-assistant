// NEW IN WEEK 3. This file did not exist in the baseline.
//
// The dependable call. Every AI feature on the server goes through callModel() below instead of
// calling the adapter directly, so the four things that make a call dependable are written once:
//   1. a time limit on each attempt           (the adapter enforces it; the feature chooses it)
//   2. retries for the failures that may pass (retry.ts decides which, and how long to wait)
//   3. one usage record per call, win or lose (usage.ts says what a record holds)
//   4. a plain message for each kind of failure, with the provider's own words kept on the server
// The feature still owns its instructions, its input and its limits. This file owns the waiting.
import { ProviderError, type Generated } from './gemini.ts'
// ── Week 4 ─────────────────────────────────────────────────────────────────────────────────────
import type { ThinkingLevel } from './gemini.ts'
// ── end Week 4 ─────────────────────────────────────────────────────────────────────────────────
import { withRetry, type AttemptedError, type RetryDeps, type RetryLimits } from './retry.ts'
import type { Feature, Outcome, UsageRecord } from './usage.ts'

/** Everything a feature decides about its call, written together where a reviewer can read it. */
export type CallLimits = RetryLimits & {
  /** The ceiling on the answer's length, and so on its cost. */
  maxOutputTokens: number
  /** How long one attempt may take before it counts as a failure. */
  timeoutMs: number
  // ── Week 4 ───────────────────────────────────────────────────────────────────────────────────
  /** How much the model thinks before it answers. Left out, the model's own default applies. */
  thinkingLevel?: ThinkingLevel
  /** A JSON schema the answer must fit. Left out, the answer is plain text. */
  responseSchema?: object
  // ── end Week 4 ───────────────────────────────────────────────────────────────────────────────
}

/** What callModel needs from the outside world. index.ts wires the real pieces; tests pass fakes. */
export type CallDeps = {
  apiKey: string
  model: string
  /** Asks a model for text once. index.ts wires this to gemini.ts; the tests pass a fake. */
  generate: (apiKey: string, model: string, system: string, input: string, limits: CallLimits) => Promise<Generated>
  /** Keeps one usage record. index.ts wires this to the database; tests collect them in a list. */
  record: (row: UsageRecord) => void
  /** Only the tests set these, to skip the real pauses. */
  retry?: RetryDeps
  /** Only the tests set this, to get a fixed clock. */
  now?: () => number
}

/** A call that worked: the text, the numbers for the card, and how many attempts it took. */
export type CallSuccess = { ok: true; text: string; usage: Generated['usage']; seconds: number; attempts: number }
/** A call that failed: an HTTP status and a message for the page. The provider's words are not here. */
export type CallFailure = { ok: false; status: number; error: string; attempts: number }

/** Asks the model on behalf of `feature`. Never throws; a failure is a value the feature can return. */
export async function callModel(
  feature: Feature,
  system: string,
  input: string,
  limits: CallLimits,
  deps: CallDeps,
): Promise<CallSuccess | CallFailure> {
  const now = deps.now ?? (() => performance.now())
  const startedAt = new Date().toISOString()
  const started = now()
  // How long the person waited is measured here, on the server, around every attempt and pause.
  const secondsSince = () => Math.round((now() - started) / 100) / 10

  try {
    const { value, attempts } = await withRetry(
      () => deps.generate(deps.apiKey, deps.model, system, input, limits),
      limits,
      deps.retry,
    )
    const seconds = secondsSince()
    deps.record({
      at: startedAt, feature, model: deps.model,
      inputTokens: value.usage.inputTokens, outputTokens: value.usage.outputTokens,
      seconds, attempts, outcome: 'success',
    })
    return { ok: true, text: value.text, usage: value.usage, seconds, attempts }
  } catch (error) {
    const attempts = (error as AttemptedError)?.attempts ?? 1
    const failure = describeFailure(error, deps.model, attempts, limits)
    // The detail stays on the server, for the developer. The page gets the plain message below.
    console.error(`${feature} failed after ${attempts} attempt(s): ${error instanceof Error ? error.message : String(error)}`)
    deps.record({
      at: startedAt, feature, model: deps.model,
      inputTokens: 0, outputTokens: 0, // a failed call reports no counts; the provider may still bill the input
      seconds: secondsSince(), attempts, outcome: failure.outcome,
    })
    return { ok: false, status: failure.status, error: failure.message, attempts }
  }
}

type Failure = { status: number; message: string; outcome: Outcome }

/**
 * Turns the error the adapter threw into three things: an HTTP status for the page, a message a
 * nurse can act on, and the outcome code for the usage record. The provider's own error text is
 * never copied into the message: it can contain the key, quota details or internal names.
 */
export function describeFailure(error: unknown, model: string, attempts: number, limits: CallLimits): Failure {
  if (error instanceof ProviderError) {
    switch (error.status) {
      case 429:
        // The trap of the week: a 429 can mean "wait a few seconds" or "the day's allowance is gone",
        // and the provider says which only in text we do not forward. After the retries are used up,
        // say both possibilities plainly.
        return {
          status: 429,
          outcome: 'busy',
          message:
            attempts > 1
              ? `The model is still asking us to wait after ${attempts} attempts. Wait a minute and try again. If this keeps happening, the project's daily limit may be used up; it resets at midnight Pacific time.`
              : 'The assistant is busy right now. Wait a minute and try again.',
        }
      case 400:
        // The provider could not read the request. In class this is almost always a mangled key.
        return { status: 401, outcome: 'bad_request', message: 'Google did not accept the Gemini key. Check it in Settings.' }
      case 401:
      case 403:
        return { status: 401, outcome: 'key_refused', message: 'Google did not accept the Gemini key. Check it in Settings.' }
      case 404:
        // Models get retired. The name can be changed in Settings, so the message names it.
        return { status: 404, outcome: 'model_not_found', message: `The model ${model} is not available. Change it in Settings.` }
      case 504:
        return {
          status: 504,
          outcome: 'timed_out',
          message: `The assistant did not answer within ${limits.timeoutMs / 1000} seconds${attempts > 1 ? `, even after ${attempts} attempts` : ''}. Try again in a moment.`,
        }
      case 500:
      case 503:
        return { status: 503, outcome: 'provider_error', message: 'The model is overloaded right now. Try again in a moment.' }
      case 0:
        return { status: 502, outcome: 'unavailable', message: "The request did not reach Google. Check this computer's internet connection and try again." }
    }
  }
  return { status: 502, outcome: 'unavailable', message: 'The assistant is unavailable right now. Nothing on this screen has changed.' }
}
