// NEW IN WEEK 4. This file did not exist before.
//
// The browser side of Intake review: one request to our own server with the form's id, like
// Summarize. Notice what is NOT here: no prompt, no schema, no model name, no key, not even the
// form. The prompt version comes from the server's saved settings; the page cannot send instructions.
import type { IntakeFormRow } from '../../lib/types'

/** One flag: a sentence in plain words, and the passages of the form it rests on, checked by the server. */
export type Flag = { finding: string; from_the_form: string[] }

/** The label: one of three words and the one sentence that quotes the form. A suggestion, never a fact. */
export type Label = { urgency: 'urgent' | 'soon' | 'routine'; reason: string }

/** The numbers under every card: what the call cost and how long it took, measured on the server. */
type Numbers = {
  version: number
  usage: { inputTokens: number; outputTokens: number; totalTokens: number; thoughtTokens?: number }
  seconds: number
  attempts: number
}

/**
 * What the page gets back. Version 4 returns the flags that passed the shape check, a label when
 * every check passed, and otherwise a sentence that says what could not be checked. The flags are
 * a list, an empty list (nothing to flag) or null (not enough on the form to review). Versions 1
 * to 3 are teaching versions and return text for a person to read.
 */
export type ReviewResult = Numbers &
  ({ kind: 'structured'; flags: Flag[] | null; label: Label | null; unchecked?: string } | { kind: 'text'; text: string })

/** Asks the server to review one visit's intake form. Throws a short, safe message on failure. */
export async function requestReview(visit: IntakeFormRow): Promise<ReviewResult> {
  let response: Response
  try {
    response = await fetch('/api/review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ formId: visit.id }),
    })
  } catch {
    throw new Error('Could not reach the server. Is npm run dev still running?')
  }
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : 'The assistant could not be reached. Try again in a moment.')
  }
  const numbers: Numbers = { version: data.version, usage: data.usage, seconds: data.seconds ?? 0, attempts: data.attempts ?? 1 }
  if (typeof data.text === 'string') return { kind: 'text', text: data.text, ...numbers }
  return { kind: 'structured', flags: data.review?.flags ?? null, label: data.label ?? null, unchecked: data.unchecked, ...numbers }
}
