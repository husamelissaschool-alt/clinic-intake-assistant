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
import { formText } from './formText.ts'
import { ProviderError, type Generated } from './gemini.ts'
import type { Patient } from '../src/lib/types.ts'

/** Longer than any real intake form. Anything bigger is refused before it costs anything. */
export const MAX_FORM_CHARS = 6000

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
  /** Asks a model for text. index.ts wires this to gemini.ts; the tests pass a fake. */
  generate: (apiKey: string, model: string, system: string, input: string) => Promise<Generated>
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

  try {
    // Job 5: call the model with the server's instructions and the server's key.
    const result = await deps.generate(deps.apiKey, deps.model, SYSTEM_INSTRUCTION, text)
    // Job 6: return only what the page needs. The raw provider response stays on the server.
    return { status: 200, body: { summary: result.text, usage: result.usage } }
  } catch (error) {
    // Never forward the provider's own error text to the browser: it can contain the key, quota
    // details or internal names. Map each failure to a short message a nurse can act on.
    if (error instanceof ProviderError) {
      if (error.status === 429) {
        // 429 means "too many requests": the key's rate limit or free quota is used up for now.
        return { status: 429, body: { error: 'The assistant is busy right now. Wait a minute and try again.' } }
      }
      if (error.status === 400 || error.status === 401 || error.status === 403) {
        // The provider refused the key itself. The most common mistake in class: a typo in the key.
        return { status: 401, body: { error: 'Google did not accept the Gemini key. Check it in Settings.' } }
      }
      if (error.status === 404) {
        // The provider does not know the model. Models get retired; the name can be changed in Settings.
        return { status: 404, body: { error: `The model ${deps.model} is not available. Change it in Settings.` } }
      }
    }
    // Everything else: log the detail for the developer, tell the nurse the form is safe.
    console.error('summarize failed:', error instanceof Error ? error.message : error)
    return { status: 502, body: { error: 'The assistant is unavailable right now. The form is unchanged.' } }
  }
}
