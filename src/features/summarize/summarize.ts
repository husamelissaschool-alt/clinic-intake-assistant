// NEW IN WEEK 2. This file did not exist in the baseline.
//
// The browser side of the Summarize feature: one function that asks our own server for a
// summary. It is deliberately small. Everything that costs money or needs a key lives on the
// server (server/summarize.ts), not here.
//
// Week 3: the page still sends ONE request and never retries. The server retries inside that one
// request, measures the time, and reports both back. Every Week 3 change in this file sits
// between a "Week 3" and an "end Week 3" marker.
import type { IntakeFormRow } from '../../lib/types'

/** What the page gets back: the summary text plus the numbers the footer of the card shows. */
export type Summary = {
  text: string
  /** Token counts as the model reported them. Tokens are what the provider bills for. */
  usage: { inputTokens: number; outputTokens: number; totalTokens: number }
  // ── Week 3 ───────────────────────────────────────────────────────────────────────────────────
  /** How long the server waited for the answer, every attempt and pause included. Measured on the server. */
  seconds: number
  /** How many times the server asked the model. 1 means the first attempt worked. */
  attempts: number
  // ── end Week 3 ───────────────────────────────────────────────────────────────────────────────
}

/**
 * Asks the server for a summary of one visit's intake form.
 * Notice what is NOT here: no model name, no instructions, no key, and not even the form.
 * The page sends only the visit's id. The server looks the form up and does the rest.
 */
export async function requestSummary(visit: IntakeFormRow): Promise<Summary> {
  let response: Response
  try {
    response = await fetch('/api/summarize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ formId: visit.id }),
    })
  } catch {
    throw new Error('Could not reach the server. Is npm run dev still running?')
  }
  // The server sends a short, safe message for each failure. Show it if we can read it.
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : 'The assistant could not be reached. Try again in a moment.')
  }
  // ── Week 3 ───────────────────────────────────────────────────────────────────────────────────
  return { text: data.summary, usage: data.usage, seconds: data.seconds ?? 0, attempts: data.attempts ?? 1 }
  // ── end Week 3 ───────────────────────────────────────────────────────────────────────────────
}
