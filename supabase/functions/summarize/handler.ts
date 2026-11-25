// The Summarize feature without any platform code, so it can be tested with a fake model.
import { ProviderError, type Generated } from '../_shared/gemini.ts'

export const MAX_FORM_CHARS = 6000

// The instructions live on the server. The browser never sees them and cannot change them.
export const SYSTEM_INSTRUCTION = `You help a front desk nurse at a small clinic by summarizing one patient intake form.
Write exactly three short lines of plain text:
Line 1: the patient's age and sex and the reason for the visit, close to the patient's own words.
Line 2: current medications and allergies, including any dose that was missed or has run out.
Line 3: anything else on the form that the nurse should read before calling the patient.
Use only what the form says. If the form does not say something, do not guess.
Do not diagnose, do not suggest a cause and do not give medical advice.`

export type Result = { status: number; body: Record<string, unknown> }
type Generate = (system: string, input: string) => Promise<Generated>

export async function summarize(payload: unknown, generate: Generate): Promise<Result> {
  // Job 2: refuse bad input before any money is spent on it.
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
    // Job 5: return only what the page needs.
    return { status: 200, body: { summary: result.text, usage: result.usage } }
  } catch (error) {
    // Never forward the provider's own error text to the browser.
    if (error instanceof ProviderError && error.status === 429) {
      return { status: 429, body: { error: 'The assistant is busy right now. Wait a minute and try again.' } }
    }
    console.error('summarize failed:', error instanceof Error ? error.message : error)
    return { status: 502, body: { error: 'The assistant is unavailable right now. The form is unchanged.' } }
  }
}
