// NEW IN WEEK 3. This file did not exist in the baseline.
//
// The dependable call. Every AI feature on the server goes through callModel() below instead of
// calling the adapter directly, so the four things that make a call dependable are written once:
//   1. a time limit on each attempt           (the adapter enforces it; the feature chooses it)
//   2. retries for the failures that may pass (retry.ts decides which, and how long to wait)
//   3. one usage record per call, win or lose (usage.ts says what a record holds)
//   4. a plain message for each kind of failure, with the provider's own words kept on the server
// The feature still owns its instructions, its input and its limits. This file owns the waiting.
//
// Week 5 adds streamModel() at the end: the same four rules for an answer that arrives a piece at
// a time, with one change that streaming forces. A retry is only possible before the first piece
// has been shown. Every Week 5 change sits between "Week 5" and "end Week 5" markers.
//
// Week 6 adds embedModel() at the end: the same four rules for a call that turns texts into
// vectors instead of writing an answer. Every Week 6 change sits between "Week 6" and "end Week 6" markers.
//
// Week 7 lets callModel's input be a list of parts (text and a scan) as well as text. Nothing else
// about the call changes: the limits, the retries, the record and the messages are the same.
// streamModel can offer the model a tool, and hands back its request when it asks for one.
import { ProviderError, type Generated } from './gemini.ts'
// ── Week 4 ─────────────────────────────────────────────────────────────────────────────────────
import type { ThinkingLevel } from './gemini.ts'
// ── end Week 4 ─────────────────────────────────────────────────────────────────────────────────
// ── Week 5 ─────────────────────────────────────────────────────────────────────────────────────
import type { Step } from './gemini.ts'
// ── end Week 5 ─────────────────────────────────────────────────────────────────────────────────
// ── Week 6 ─────────────────────────────────────────────────────────────────────────────────────
import type { Embedded, EmbedInput, EmbedKind } from './gemini.ts'
// ── end Week 6 ─────────────────────────────────────────────────────────────────────────────────
// ── Week 7 ──────────────────────────────────────────────────────────────────────────────────────
import type { ModelInput, ModelStep, Tool, ToolRequest } from './gemini.ts'
// ── end Week 7 ──────────────────────────────────────────────────────────────────────────────────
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

/**
 * What callModel needs from the outside world. index.ts wires the real pieces; tests pass fakes.
 * Week 7: `Input` is what the feature sends. Text for every feature before Week 7, and text unless
 * a feature says otherwise; Read the scan sends a list of parts.
 */
export type CallDeps<Input extends ModelInput = string> = {
  apiKey: string
  model: string
  /** Asks a model for text once. index.ts wires this to gemini.ts; the tests pass a fake. */
  generate: (apiKey: string, model: string, system: string, input: Input, limits: CallLimits) => Promise<Generated>
  /** Keeps one usage record. index.ts wires this to the database; tests collect them in a list. */
  record: (row: UsageRecord) => void
  /** Only the tests set these, to skip the real pauses. */
  retry?: RetryDeps
  /** Only the tests set this, to get a fixed clock. */
  now?: () => number
}

/** A call that worked: the text, the numbers for the card, and how many attempts it took. */
export type CallSuccess = { ok: true; text: string; usage: Generated['usage']; seconds: number; attempts: number; toolRequest?: ToolRequest /* Week 7 */ }
/** A call that failed: an HTTP status and a message for the page. The provider's words are not here. */
export type CallFailure = { ok: false; status: number; error: string; attempts: number }

/** Asks the model on behalf of `feature`. Never throws; a failure is a value the feature can return. */
export async function callModel<Input extends ModelInput = string>(
  feature: Feature,
  system: string,
  input: Input, // Week 7: text, or a list of parts
  limits: CallLimits,
  deps: CallDeps<Input>,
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
      // ── Week 6: said the way the nurse hears it. 503 means Google's servers are full, not that the
      // request was wrong, and a 500 is Google's error, not ours.
      case 503:
        return {
          status: 503,
          outcome: 'provider_error',
          message:
            attempts > 1
              ? `Google is busy and did not answer after ${attempts} attempts. Wait a minute and try again.`
              : 'Google is busy right now. Wait a minute and try again.',
        }
      case 500:
        return { status: 503, outcome: 'provider_error', message: "Google's servers had an error. Wait a minute and try again." }
      // ── end Week 6
      case 0:
        return { status: 502, outcome: 'unavailable', message: "The request did not reach Google. Check this computer's internet connection and try again." }
    }
  }
  return { status: 502, outcome: 'unavailable', message: 'The assistant is unavailable right now. Nothing on this screen has changed.' }
}

// ── Week 5 ─────────────────────────────────────────────────────────────────────────────────────

/** What a streamed feature decides about its call. Two time limits instead of one. */
export type StreamLimits = RetryLimits & {
  maxOutputTokens: number
  /** How long to wait for the first piece of text. */
  firstPieceMs: number
  /** How long the whole answer may take. */
  totalMs: number
  thinkingLevel?: ThinkingLevel
  // ── Week 7 ────────────────────────────────────────────────────────────────────────────────────
  /** The tools the model may ask for in this call. Left out, it can only answer. */
  tools?: Tool[]
  // ── end Week 7 ────────────────────────────────────────────────────────────────────────────────
}

/** What streamModel needs from the outside world. Like CallDeps, with a streaming call in place of generate. */
export type StreamDeps = Omit<CallDeps, 'generate'> & {
  /** Asks a model for a streamed answer once, handing on each piece. index.ts wires this to gemini.ts. */
  stream: (apiKey: string, model: string, system: string, input: (Step | ModelStep)[], limits: StreamLimits, onText: (piece: string) => void) => Promise<Generated>
}

/** A streamed call that failed. `stopped` is true when some of the answer had already been shown. */
export type StreamFailure = CallFailure & { stopped: boolean }

/** The sentence under an answer that stopped partway. Kept here so the tests can quote it. */
export const STOPPED_MESSAGE = 'The answer stopped partway. Ask again.'

/**
 * Thrown when an attempt fails after the nurse has already seen part of the answer. It is not a
 * ProviderError, so retry.ts treats it as permanent: a second attempt would show the answer
 * starting over under the half that is already on screen.
 */
class StoppedPartway extends Error {
  original: unknown
  constructor(original: unknown) {
    super('The answer stopped after it had started.')
    this.original = original
  }
}

/**
 * Asks the model on behalf of `feature` and hands each piece of the answer to `onText` as it
 * arrives. Never throws. The rules are callModel's (time limits, retries, one usage record, a plain
 * message), with the streaming exception: once a piece has been handed on, there is no retry.
 */
export async function streamModel(
  feature: Feature,
  system: string,
  input: (Step | ModelStep)[], // Week 7: a tool's result is a step too
  limits: StreamLimits,
  onText: (piece: string) => void,
  deps: StreamDeps,
): Promise<CallSuccess | StreamFailure> {
  const now = deps.now ?? (() => performance.now())
  const startedAt = new Date().toISOString()
  const started = now()
  const secondsSince = () => Math.round((now() - started) / 100) / 10
  let piecesShown = 0

  try {
    const { value, attempts } = await withRetry(
      async () => {
        try {
          return await deps.stream(deps.apiKey, deps.model, system, input, limits, (piece) => {
            piecesShown++
            onText(piece)
          })
        } catch (error) {
          // Before the first piece, the error goes to withRetry as it is and may be retried.
          // After it, the error is wrapped so that it is not.
          throw piecesShown > 0 ? new StoppedPartway(error) : error
        }
      },
      limits,
      deps.retry,
    )
    const seconds = secondsSince()
    deps.record({
      at: startedAt, feature, model: deps.model,
      inputTokens: value.usage.inputTokens, outputTokens: value.usage.outputTokens,
      seconds, attempts, outcome: 'success',
    })
    return { ok: true, text: value.text, usage: value.usage, seconds, attempts, ...(value.toolRequest && { toolRequest: value.toolRequest }) }
  } catch (error) {
    const attempts = (error as AttemptedError)?.attempts ?? 1
    const stopped = error instanceof StoppedPartway
    const cause = stopped ? error.original : error
    // Before any text, a timeout can only be the first-piece limit, so that is the number the message names.
    const failure = describeFailure(cause, deps.model, attempts, { ...limits, timeoutMs: limits.firstPieceMs })
    console.error(`${feature} failed after ${attempts} attempt(s)${stopped ? ', partway through the answer' : ''}: ${cause instanceof Error ? cause.message : String(cause)}`)
    deps.record({
      at: startedAt, feature, model: deps.model,
      inputTokens: 0, outputTokens: 0,
      seconds: secondsSince(), attempts, outcome: failure.outcome,
    })
    return { ok: false, status: failure.status, error: stopped ? STOPPED_MESSAGE : failure.message, attempts, stopped }
  }
}
// ── end Week 5 ─────────────────────────────────────────────────────────────────────────────────

// ── Week 6 ─────────────────────────────────────────────────────────────────────────────────────

/** What an embedding call decides: the Week 3 retry rules and one time limit per attempt. */
export type EmbedLimits = RetryLimits & { timeoutMs: number }

/** What embedModel needs from the outside world. Like CallDeps, with an embedding call in place of generate. */
export type EmbedDeps = Omit<CallDeps, 'generate'> & {
  /** Turns texts into vectors once. index.ts wires this to gemini.ts; the tests pass a stand-in. */
  embed: (apiKey: string, model: string, texts: EmbedInput[], kind: EmbedKind, limits: EmbedLimits) => Promise<Embedded>
}

/** An embedding call that worked: the vectors, the numbers for the usage row, and the attempts. */
export type EmbedSuccess = { ok: true; vectors: number[][]; usage: Embedded['usage']; seconds: number; attempts: number }

/**
 * Turns texts into vectors on behalf of `feature`, with the same four rules as callModel: a time
 * limit, retries for the failures that may pass, one usage record win or lose, a plain message.
 * The usage record holds the embedding model's name and the token count, never a text. Never throws.
 */
export async function embedModel(
  feature: Feature,
  texts: EmbedInput[],
  kind: EmbedKind,
  limits: EmbedLimits,
  deps: EmbedDeps,
): Promise<EmbedSuccess | CallFailure> {
  const now = deps.now ?? (() => performance.now())
  const startedAt = new Date().toISOString()
  const started = now()
  const secondsSince = () => Math.round((now() - started) / 100) / 10
  try {
    const { value, attempts } = await withRetry(() => deps.embed(deps.apiKey, deps.model, texts, kind, limits), limits, deps.retry)
    const seconds = secondsSince()
    deps.record({
      at: startedAt, feature, model: deps.model,
      inputTokens: value.usage.inputTokens, outputTokens: 0,
      seconds, attempts, outcome: 'success',
    })
    return { ok: true, vectors: value.vectors, usage: value.usage, seconds, attempts }
  } catch (error) {
    const attempts = (error as AttemptedError)?.attempts ?? 1
    const failure = describeFailure(error, deps.model, attempts, { ...limits, maxOutputTokens: 0 })
    console.error(`${feature} failed after ${attempts} attempt(s): ${error instanceof Error ? error.message : String(error)}`)
    deps.record({
      at: startedAt, feature, model: deps.model,
      inputTokens: 0, outputTokens: 0,
      seconds: secondsSince(), attempts, outcome: failure.outcome,
    })
    return { ok: false, status: failure.status, error: failure.message, attempts }
  }
}
// ── end Week 6 ─────────────────────────────────────────────────────────────────────────────────
