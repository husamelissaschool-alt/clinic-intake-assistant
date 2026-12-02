// NEW IN WEEK 2. This file did not exist in the baseline.
//
// The Summarize feature without any Express or database code, so it can be tested with a fake
// model and a fake patient. index.ts does the parts that touch the outside world (the request,
// the database, the saved key) and hands them to summarize() below as plain functions and values.
//
// The feature has six jobs, numbered in the comments below:
//   1. refuse bad input
//   2. refuse to run without a key
//   3. find the patient in the database
//   4. build the text the model will read (formText.ts leaves the identifying details out)
//   5. call the model with the server's instructions
//   6. return only what the page needs
//
// Week 3 changes job 5: the call now goes through callModel.ts, which adds a time limit, retries
// and a usage record, and it maps every failure to a plain message. The limits are written here,
// beside the call. Every Week 3 change in this file sits between a "Week 3" and an "end Week 3" marker.
import { formText } from './formText.ts'
import type { Patient } from '../src/lib/types.ts'
// ── Week 3 ─────────────────────────────────────────────────────────────────────────────────────
import { callModel, type CallLimits } from './callModel.ts'
import type { Generated } from './gemini.ts'
import type { RetryDeps } from './retry.ts'
import type { UsageRecord } from './usage.ts'
// ── end Week 3 ─────────────────────────────────────────────────────────────────────────────────

/** Longer than any real intake form. Anything bigger is refused before it costs anything. */
export const MAX_FORM_CHARS = 6000

// ── Week 3 ─────────────────────────────────────────────────────────────────────────────────────
/**
 * The limits on every Summarize call, in one place a reviewer can read without opening the
 * adapter. Change a number here and the server restarts with the new one.
 */
export const LIMITS: CallLimits = {
  maxOutputTokens: 1000, // three short lines need far less; this is a ceiling, not a target
  timeoutMs: 10_000, // one attempt may take 10 seconds; a normal answer takes about one
  maxAttempts: 3, // the first try and at most two more
  firstPauseMs: 1000, // 1 second before the second attempt, 2 seconds before the third
  jitterMs: 500, // plus up to half a second at random, so retries do not line up
}
// ── end Week 3 ─────────────────────────────────────────────────────────────────────────────────

// The instructions live on the server. The browser never sees them and cannot change them.
// Change the wording here and the server restarts; no browser code needs to change.
export const SYSTEM_INSTRUCTION = `You help a front desk nurse at a small clinic by summarizing one patient intake form.
Write exactly three short lines of plain text:
Line 1: the patient's age and sex and the reason for the visit, close to the patient's own words.
Line 2: current medications and allergies, including any dose that was missed or has run out.
Line 3: anything else on the form that the nurse should read before calling the patient.
Use only what the form says. If the form does not say something, do not guess.
Do not diagnose, do not suggest a cause and do not give medical advice.`

/** What the handler gives back: an HTTP status and a JSON body. index.ts sends it as the response. */
export type Result = { status: number; body: Record<string, unknown> }

/** Everything the handler needs from the outside world, so the tests can hand it fakes. */
export type Deps = {
  /** Looks a patient up by id. index.ts wires this to the database. */
  findPatient: (id: string) => Patient | undefined
  /** The saved Gemini key, or undefined when none is saved yet. */
  apiKey: string | undefined
  /** The model name to call: from Settings, the environment, or the default in gemini.ts. */
  model: string
  /** Asks a model for text once. index.ts wires this to gemini.ts; the tests pass a fake. */
  generate: (apiKey: string, model: string, system: string, input: string, limits: CallLimits) => Promise<Generated>
  // ── Week 3 ───────────────────────────────────────────────────────────────────────────────────
  /** Keeps one usage record per call. index.ts wires this to the database. */
  record: (row: UsageRecord) => void
  /** Only the tests set this, so retries do not really wait. */
  retry?: RetryDeps
  // ── end Week 3 ───────────────────────────────────────────────────────────────────────────────
}

/** Checks the request, asks the model and shapes the reply. Never throws. */
export async function summarize(payload: unknown, deps: Deps): Promise<Result> {
  // Job 1: refuse bad input. `payload` is whatever JSON the browser sent, so check every
  // assumption about it before anything else happens.
  const patientId = (payload as { patientId?: unknown } | null)?.patientId
  if (typeof patientId !== 'string' || patientId.trim().length === 0) {
    return { status: 400, body: { error: 'The request did not say which patient to summarize.' } }
  }

  // Job 2: no key, no call. This is the message a student sees before they open Settings.
  if (!deps.apiKey) {
    return { status: 503, body: { error: 'No Gemini key is saved yet. Open Settings and add one to use the assistant.' } }
  }

  // Job 3: the server looks the patient up itself. The browser sends only an id, never the form.
  const patient = deps.findPatient(patientId)
  if (!patient) return { status: 404, body: { error: 'That patient is not in the database.' } }

  // Job 4: build the text. formText() leaves the name, contact details and insurance out.
  const text = formText(patient)
  if (text.length > MAX_FORM_CHARS) {
    return { status: 400, body: { error: 'The form text is too long to summarize.' } }
  }

  // ── Week 3 ───────────────────────────────────────────────────────────────────────────────────
  // Job 5: call the model with the server's instructions, the server's key and the limits above.
  // callModel() waits and retries as needed, writes the usage record, and never throws.
  const call = await callModel('Summarize', SYSTEM_INSTRUCTION, text, LIMITS, {
    apiKey: deps.apiKey,
    model: deps.model,
    generate: deps.generate,
    record: deps.record,
    retry: deps.retry,
  })
  // A failure arrives as a status and a plain message. The provider's own words stayed on the server.
  if (!call.ok) return { status: call.status, body: { error: call.error, attempts: call.attempts } }

  // Job 6: return only what the page needs. The raw provider response stays on the server.
  return { status: 200, body: { summary: call.text, usage: call.usage, seconds: call.seconds, attempts: call.attempts } }
  // ── end Week 3 ───────────────────────────────────────────────────────────────────────────────
}
