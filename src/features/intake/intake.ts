// NEW IN WEEK 4. This file did not exist before.
//
// The browser side of Structured intake: one request to our own server with the patient's id.
// Notice what is NOT here: no prompt, no schema, no model name, no key, not even the form. The
// prompt version comes from the server's saved settings; the page cannot send instructions.
import type { Patient } from '../../lib/types'

/** The four named fields of a structured answer. null means the form did not say. */
export type IntakeFields = {
  reason_for_visit: string | null
  symptoms: string[] | null
  medications: { name: string; dose: string | null; note: string | null }[] | null
  allergies: { name: string; reaction: string | null }[] | null
}

/** The flag: a label and the one sentence that quotes the form. A suggestion, never a fact. */
export type Flag = { urgency: 'urgent' | 'soon' | 'routine'; reason: string }

/** The numbers under every card: what the call cost and how long it took, measured on the server. */
type Numbers = {
  version: number
  usage: { inputTokens: number; outputTokens: number; totalTokens: number; thoughtTokens?: number }
  seconds: number
  attempts: number
}

/**
 * What the page gets back. Version 4 returns fields that passed the shape check, a flag when every
 * check passed, and otherwise a sentence that says what could not be checked. Versions 1 to 3 are
 * teaching versions and return text for a person to read.
 */
export type IntakeResult = Numbers &
  ({ kind: 'structured'; intake: IntakeFields; flag: Flag | null; unchecked?: string } | { kind: 'text'; text: string })

/** Asks the server to read one intake form into fields. Throws a short, safe message on failure. */
export async function requestIntake(patient: Patient): Promise<IntakeResult> {
  let response: Response
  try {
    response = await fetch('/api/intake', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ patientId: patient.id }),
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
  return { kind: 'structured', intake: data.intake, flag: data.flag ?? null, unchecked: data.unchecked, ...numbers }
}
