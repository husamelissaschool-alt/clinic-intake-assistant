// NEW IN WEEK 2. This file did not exist in the baseline.
//
// The browser side of the Summarize feature: one function that asks our own server for a
// summary. It is deliberately small. Everything that costs money or needs a key lives on the
// server (server/summarize.ts), not here.
import type { IntakeFormRow } from '../../lib/types'

/** What the page gets back: the summary text plus the numbers the footer of the card shows. */
export type Summary = {
  text: string
  /** Token counts as the model reported them. Tokens are what the provider bills for. */
  usage: { inputTokens: number; outputTokens: number; totalTokens: number }
  /** Round trip from click to answer, measured in the browser. */
  seconds: number
}

/**
 * Asks the server for a summary of one visit's intake form.
 * Notice what is NOT here: no model name, no instructions, no key, and not even the form.
 * The page sends only the visit's id. The server looks the form up and does the rest.
 */
export async function requestSummary(visit: IntakeFormRow): Promise<Summary> {
  const started = performance.now()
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
  return { text: data.summary, usage: data.usage, seconds: (performance.now() - started) / 1000 }
}
