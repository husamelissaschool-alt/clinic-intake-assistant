// NEW IN WEEK 2. This file did not exist in the baseline.
//
// The Summarize feature without any platform code, so it can be tested with a fake model.
// index.ts does the parts that need Deno and Supabase (reading the request, checking the nurse,
// reading the key) and then hands the parsed body and a `generate` function to summarize() below.
//
// The function has five jobs. They are numbered in comments across index.ts and this file:
//   1. check the caller                 (index.ts)
//   2. refuse bad input                 (here)
//   3. build the prompt                 (here: the instructions are a constant on the server)
//   4. call the model                   (here, through `generate`, which index.ts wires to gemini.ts)
//   5. return only what the page needs  (here)
import { ProviderError, type Generated } from '../_shared/gemini.ts'

/** Longer than any real intake form. Anything bigger is refused before it costs anything. */
export const MAX_FORM_CHARS = 6000

// The instructions live on the server. The browser never sees them and cannot change them.
// Change the wording here and redeploy; no browser code needs to change.
export const SYSTEM_INSTRUCTION = `You help a front desk nurse at a small clinic by summarizing one patient intake form.
Write exactly three short lines of plain text:
Line 1: the patient's age and sex and the reason for the visit, close to the patient's own words.
Line 2: current medications and allergies, including any dose that was missed or has run out.
Line 3: anything else on the form that the nurse should read before calling the patient.
Use only what the form says. If the form does not say something, do not guess.
Do not diagnose, do not suggest a cause and do not give medical advice.`

/** What the handler gives back: an HTTP status and a JSON body. index.ts turns it into a Response. */
export type Result = { status: number; body: Record<string, unknown> }
/** The one thing the handler needs from the outside world: a way to ask a model for text. */
type Generate = (system: string, input: string) => Promise<Generated>

/** Checks the request body, asks the model and shapes the reply. Never throws. */
export async function summarize(payload: unknown, generate: Generate): Promise<Result> {
  // Job 2: refuse bad input before any money is spent on it.
  // `payload` is whatever JSON the browser sent, so check every assumption about it.
  const formText = (payload as { formText?: unknown } | null)?.formText
  if (typeof formText !== 'string' || formText.trim().length === 0) {
    return { status: 400, body: { error: 'There is no form text to summarize.' } }
  }
  if (formText.length > MAX_FORM_CHARS) {
    return { status: 400, body: { error: 'The form text is too long to summarize.' } }
  }

  try {
    // Jobs 3 and 4: build the prompt and call the model.
    const result = await generate(SYSTEM_INSTRUCTION, formText)
    // Job 5: return only what the page needs. The raw provider response stays on the server.
    return { status: 200, body: { summary: result.text, usage: result.usage } }
  } catch (error) {
    // Never forward the provider's own error text to the browser: it can contain the key, quota
    // details or internal names. Map each failure to a short message a nurse can act on.
    if (error instanceof ProviderError && error.status === 429) {
      // 429 means "too many requests": the project's rate limit or quota is used up for now.
      return { status: 429, body: { error: 'The assistant is busy right now. Wait a minute and try again.' } }
    }
    // Everything else: log the detail for the developer, tell the nurse the form is safe.
    console.error('summarize failed:', error instanceof Error ? error.message : error)
    return { status: 502, body: { error: 'The assistant is unavailable right now. The form is unchanged.' } }
  }
}
