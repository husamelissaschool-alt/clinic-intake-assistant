// NEW IN WEEK 6. This file did not exist before.
//
// The browser side of Check against clinic rules: one request to our own server with the form's
// id, like Summarize and Review. Notice what is NOT here: no query, no document, no passage, no
// prompt, no key. The server builds the queries from the form it already has, searches its own
// index, and asks the model. The page only says which visit.
import type { IntakeFormRow } from '../../lib/types'

/** Where a rule came from: the document's title and the section's heading. */
export type Source = { document: string; section: string }

/** One alert, after the server's checks. `checked` false comes with the sentence that says why. */
export type Alert = {
  rule: string
  from_the_form: string[]
  from_the_rule: string
  source: Source
  checked: boolean
  reason?: string
}

/** One rule that was sent to the model: which passage, where from, how close, and which lines of the form found it. */
export type SentRule = Source & { passageId: number; score: number; foundBy: string[] }

/** The search detail: the exact text embedded for each line of the form, and every passage compared. */
export type Search = {
  queries: { label: string; text: string; kind: 'medication' | 'allergy' | 'note' }[]
  compared: (Source & { passageId: number; score: number; sent: boolean })[]
}

/** The numbers under the card. `finding` is the embedding call; `usage` the model call. */
type Numbers = {
  usage?: { inputTokens: number; outputTokens: number; totalTokens: number; thoughtTokens?: number }
  seconds?: number
  attempts?: number
  finding?: { inputTokens: number; seconds: number; attempts: number }
}

/**
 * What the page gets back. Three outcomes: the form had nothing to search for (no call was made);
 * no passage was close to anything on the form (the search ran, the model was not asked); or the
 * model was asked and the alerts, checked one by one, are here, possibly an empty list.
 */
export type RulesResult = Numbers & {
  outcome: 'nothing_to_check' | 'nothing_close' | 'checked'
  message?: string
  note?: string
  alerts: Alert[]
  rules: SentRule[]
  search: Search
}

/** Asks the server to check one visit's form against the clinic rules. Throws a short, safe message on failure. */
export async function requestRulesCheck(visit: IntakeFormRow): Promise<RulesResult> {
  let response: Response
  try {
    response = await fetch('/api/rules-check', {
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
  return data as RulesResult
}

/** One passage of the clinic documents, for the nurse to read a source in full. */
export type PassageText = Source & { id: number; position: number; text: string }

export async function loadPassage(id: number): Promise<PassageText> {
  const response = await fetch(`/api/passages/${id}`)
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Error(typeof data?.error === 'string' ? data.error : 'Could not load the passage.')
  return data as PassageText
}
