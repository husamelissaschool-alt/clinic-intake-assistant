// NEW IN WEEK 3. This file did not exist in the baseline.
//
// What the app remembers about every model call: the numbers and a label, never the text.
// A usage record answers "what did this cost, how long did it take, and did it work?" without
// holding anything a patient said or anything a key could leak. The rows live in the ai_calls
// table (db.ts writes and reads them); this file says what a row means.

/** Which feature made the call. One more name is added each week a feature arrives. */
export type Feature =
  | 'Summarize'
  | 'Test connection'
  // ── Week 4 ───────────────────────────────────────────────────────────────────────────────────
  // The four prompt versions each get a name, so the usage panel can show what each step cost.
  // 'Intake review' is the app's own, version 4; the other three are the teaching control's.
  | 'Review v1 zero-shot'
  | 'Review v2 few-shot'
  | 'Review v3 reasoning'
  | 'Intake review'
  // ── end Week 4 ───────────────────────────────────────────────────────────────────────────────
  // ── Week 5 ───────────────────────────────────────────────────────────────────────────────────
  // One row per question. Its tokens in include the whole conversation sent with the question,
  // so the panel shows the cost of a conversation growing turn by turn.
  | 'Ask about this patient'
  // ── end Week 5 ───────────────────────────────────────────────────────────────────────────────
  // ── Week 6 ───────────────────────────────────────────────────────────────────────────────────
  // Three names for one feature. The two embedding calls get their own, so the panel shows what
  // indexing cost once and what finding the rules costs on every check, apart from the model call.
  | 'Index documents' // one row per batch of passages embedded
  | 'Find rules' // one row per check: every query of the form, in one batch
  | 'Check against clinic rules' // the model call that reads the form and the rules
  // ── end Week 6 ───────────────────────────────────────────────────────────────────────────────
  // ── Week 7 ────────────────────────────────────────────────────────────────────────────────────
  // One row per scan read. Its tokens in include the picture, which costs about as much as a page of text.
  | 'Read the scan'
  // ── end Week 7 ───────────────────────────────────────────────────────────────────────────────
  // ── Week 8 ────────────────────────────────────────────────────────────────────────────────────
  // One row per summary judged. Scoring costs calls too, so it is in the same table as everything else.
  | 'Judge a summary'
  // ── end Week 8 ───────────────────────────────────────────────────────────────────────────────
  // ── Week 9 ────────────────────────────────────────────────────────────────────────────────────
  // One row per form checked before another feature reads it. A guardrail is a call too, with a cost.
  | 'Injection check'
  // ── end Week 9 ───────────────────────────────────────────────────────────────────────────────

/** How a call ended. A short code in the database; outcomeLabel() turns it into words. */
export type Outcome =
  | 'success'
  | 'busy' // 429: the provider asked us to wait, and we ran out of attempts
  | 'key_refused' // 401 or 403: the key is wrong or has no access
  | 'bad_request' // 400: the provider could not read the request
  | 'model_not_found' // 404: no model of that name
  | 'timed_out' // our own time limit ran out on every attempt
  | 'provider_error' // 500 or 503: the provider's side failed
  | 'unavailable' // anything else: no network, an unusable answer

/** One row. Compare it with what is NOT here: no patient id, no form text, no answer, no key. */
export type UsageRecord = {
  at: string // when the call started, ISO 8601
  feature: Feature
  model: string // the model that was asked; for an embedding call, the embedding model
  inputTokens: number
  outputTokens: number
  seconds: number // from the first attempt to the final answer, pauses included, measured on the server
  attempts: number // 1 when the first attempt worked
  outcome: Outcome
}

/** The words the usage panel shows for an outcome. "Success after 2 retries" is a success that took 3 attempts. */
export function outcomeLabel(outcome: Outcome, attempts: number): string {
  if (outcome === 'success') {
    if (attempts <= 1) return 'Success'
    if (attempts === 2) return 'Success after a retry'
    return `Success after ${attempts - 1} retries`
  }
  const labels: Record<Exclude<Outcome, 'success'>, string> = {
    busy: 'Busy (429)',
    key_refused: 'Key refused (401)',
    bad_request: 'Bad request (400)',
    model_not_found: 'Model not found (404)',
    timed_out: 'Timed out',
    provider_error: 'Provider error (500/503)',
    unavailable: 'Unavailable',
  }
  return labels[outcome]
}

/** The four questions a day of records answers: how many calls, what they cost, how many failed, how many needed a retry. */
export type Totals = { calls: number; inputTokens: number; outputTokens: number; failed: number; retried: number }

export function totals(rows: UsageRecord[]): Totals {
  return rows.reduce<Totals>(
    (sum, row) => ({
      calls: sum.calls + 1,
      inputTokens: sum.inputTokens + row.inputTokens,
      outputTokens: sum.outputTokens + row.outputTokens,
      failed: sum.failed + (row.outcome === 'success' ? 0 : 1),
      retried: sum.retried + (row.attempts > 1 ? 1 : 0),
    }),
    { calls: 0, inputTokens: 0, outputTokens: 0, failed: 0, retried: 0 },
  )
}
