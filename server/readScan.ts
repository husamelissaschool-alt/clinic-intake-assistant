// NEW IN WEEK 7. This file did not exist before.
//
// Read the scan: the Week 7 feature. The nurse picks the scan of a paper form on the New patient
// screen, the model reads the picture, and the form fills in. It has the jobs of review.ts, in
// the same order, with one difference at the top: the patient is not in the database yet, so the
// page sends the scan itself instead of an id.
//   1. refuse bad input: a file that is not a scan, an empty one, one that is too large or damaged
//   2. refuse to run without a key
//   3. send the picture with the instructions and the schema, in one call through callModel
//   4. check the shape; a wrong shape shows nothing from the model
//   5. check the values, box by box (readScanChecks.ts)
//   6. return the reading, the marked boxes and the numbers
//
// What is NOT here: the database. Nothing is saved by reading a scan. The model fills in a draft
// on the nurse's screen, the nurse compares it with the paper, and the Save button that was there
// in Week 1 saves it, through the same checks as a form typed by hand (newPatient.ts).
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { callModel, type CallDeps, type CallLimits } from './callModel.ts'
import type { InputPart } from './gemini.ts'
import { checkReading, parseReading } from './readScanChecks.ts'
import { READ_SCAN_SCHEMA } from './readScanSchema.ts'
import { MAX_SCAN_BYTES, SCAN_TYPES } from './scans.ts'
import type { Result } from './summarize.ts'

/** The limits on every reading, written where a reviewer can read them. */
export const LIMITS: CallLimits = {
  maxOutputTokens: 4000, // a full form comes back in about 1,100 tokens; a ceiling, not a target
  timeoutMs: 30_000, // most readings take 2 to 4 seconds
  thinkingLevel: 'minimal', // copying is reading, not reasoning: more thinking was slower and no more accurate
  responseSchema: READ_SCAN_SCHEMA,
  maxAttempts: 3,
  firstPauseMs: 1000,
  jitterMs: 500,
}

/** The sentences the nurse may see. Kept here so the tests can quote them. */
export const MESSAGES = {
  notAScan: 'A scan can be a JPEG, PNG or WebP image, or a PDF.',
  empty: 'The scan has no data.',
  tooLarge: 'The scan is larger than 20 MB.',
  damaged: 'This file does not open as a picture or a PDF. Check it, then upload the scan again.',
  refused: 'Google did not accept the request. Check that the scan opens, then check the Gemini key in Settings.',
  noKey: 'No Gemini key is saved yet. Open Settings and add one to use the assistant.',
  wrongShape: "The assistant's answer did not have the expected shape, so nothing from it is shown. Try again, or type the form from the paper.",
}

/** Everything the feature needs from the outside world, so the tests can hand it fakes. */
export type Deps = Omit<CallDeps<InputPart[]>, 'apiKey'> & { apiKey: string | undefined; version?: ReadVersion }

// ── Week 8 (December 14) ──────────────────────────────────────────────────────────────────────────
/**
 * Another version of the instructions, for the Scores panel's dropdown (readScanVersions.ts): the
 * prompt, and the parts to send before the scan, such as a sample form. Left out, the original
 * instructions are used, as the nurse's button always does.
 */
export type ReadVersion = { name: string; prompt: string; before: InputPart[] }
// ── end Week 8 ───────────────────────────────────────────────────────────────────────────────────

/**
 * What the model is sent: one line of text, then the scan. An image is one more part of the
 * input, beside the text; nothing else about the call changes. A PDF is a "document" part.
 */
export function scanInput(type: string, data: string): InputPart[] {
  return [
    { type: 'text', text: 'Copy this form.' },
    { type: type === 'application/pdf' ? 'document' : 'image', data, mime_type: type },
  ]
}

/**
 * Whether the file starts the way its kind of file always starts. A file can be called .jpg and
 * hold something else. Google answers that with the same status as a wrong key, so without this
 * check the nurse would be sent to Settings for a file that was copied badly.
 */
export function startsLike(type: string, data: string): boolean {
  const start = Buffer.from(data.slice(0, 24), 'base64').toString('latin1')
  if (type === 'image/jpeg') return start.startsWith('\xff\xd8')
  if (type === 'image/png') return start.startsWith('\x89PNG')
  if (type === 'image/webp') return start.startsWith('RIFF') && start.slice(8, 12) === 'WEBP'
  return start.startsWith('%PDF')
}

/** Checks the request, reads the scan, checks the reading and shapes the reply. Never throws. */
export async function readScan(payload: unknown, deps: Deps): Promise<Result> {
  // Job 1: refuse bad input, before it costs anything.
  const body = (payload ?? {}) as { type?: unknown; data?: unknown }
  const type = typeof body.type === 'string' ? body.type : ''
  if (!SCAN_TYPES[type]) return { status: 400, body: { error: MESSAGES.notAScan } }
  const data = typeof body.data === 'string' ? body.data : ''
  if (!data) return { status: 400, body: { error: MESSAGES.empty } }
  if (Buffer.byteLength(data, 'base64') > MAX_SCAN_BYTES) return { status: 400, body: { error: MESSAGES.tooLarge } }
  if (!startsLike(type, data)) return { status: 400, body: { error: MESSAGES.damaged } }

  // Job 2: no key, no call.
  if (!deps.apiKey) return { status: 503, body: { error: MESSAGES.noKey } }

  // Job 3: one call. The same path as every other feature: the time limit, the retries, the usage record.
  // Week 8 (December 14): the panel may pick another version of the instructions; the nurse's button never does.
  const system = deps.version?.prompt ?? readScanPrompt()
  const input = [...(deps.version?.before ?? []), ...scanInput(type, data)]
  const call = await callModel('Read the scan', system, input, LIMITS, { ...deps, apiKey: deps.apiKey })
  // A refusal can be about the key or about the picture, and Google's status does not say which.
  if (!call.ok) return { status: call.status, body: { error: call.status === 401 ? MESSAGES.refused : call.error, attempts: call.attempts } }

  // Job 4: the shape. The answer holds a patient's details, so it is not written to the log.
  const asRead = parseReading(call.text)
  if (!asRead) {
    console.error('Read the scan: the answer did not fit the schema.')
    return { status: 502, body: { error: MESSAGES.wrongShape, attempts: call.attempts } }
  }

  // Jobs 5 and 6: the values, then only what the page needs.
  const { reading, marks } = checkReading(asRead)
  return { status: 200, body: { reading, marks, usage: call.usage, seconds: call.seconds, attempts: call.attempts } }
}

const promptFile = join(dirname(fileURLToPath(import.meta.url)), 'prompts', 'read-scan.txt')
/**
 * The instructions, from prompts/read-scan.txt. Week 8 (December 14): read for every call instead of
 * once and kept, so an edit to the file counts on the next reading without restarting the server.
 * The file is a few hundred bytes; the scan beside it is a few hundred thousand.
 */
export function readScanPrompt(): string {
  return readFileSync(promptFile, 'utf8').trim()
}
