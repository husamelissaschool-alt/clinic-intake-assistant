// NEW IN WEEK 3. This file did not exist in the baseline.
//
// The browser side of AI usage: one request that asks the server for today's call records and
// their totals. The page shows them; it does not compute anything itself. What a record holds,
// and what it never holds, is decided on the server in server/usage.ts.

/** One call, as the server reports it. Numbers and labels only: no form text, no answer, no key. */
export type UsageRow = {
  at: string // when the call started, ISO 8601
  feature: string // 'Summarize' or 'Test connection'
  model: string
  inputTokens: number
  outputTokens: number
  seconds: number
  attempts: number
  outcome: string // the short code, for example 'success' or 'busy'
  label: string // the words for it, for example 'Success after a retry' or 'Busy (429)'
}

export type UsageTotals = { calls: number; inputTokens: number; outputTokens: number; failed: number; retried: number }

export type Usage = { calls: UsageRow[]; totals: UsageTotals }

/** Asks the server for today's records, newest first, with the totals. */
export async function loadUsage(): Promise<Usage> {
  let response: Response
  try {
    response = await fetch('/api/usage')
  } catch {
    throw new Error('Could not reach the server. Is npm run dev still running?')
  }
  if (!response.ok) throw new Error('Could not load the usage records.')
  return (await response.json()) as Usage
}
