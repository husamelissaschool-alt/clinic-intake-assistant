// NEW IN WEEK 4. This file did not exist before.
//
// What our code does with a structured answer before a nurse sees any of it. Four checks, and
// none of them needs AI. They are the four of the week's slide 28:
//   1. the shape:          the text parses as JSON, every required field is present, each has the right type
//   2. the allowed values: the urgency is exactly one of the three labels
//   3. the source:         every medication, allergy and symptom in the answer appears in the form text that was sent
//   4. the size:           the reason is one sentence, and no list is longer than the form's own
//
// The schema in the request already asks the provider for 1 and 2. We check anyway, because a
// provider can change and a call can be cut off (slide 27). Only our code can ask 3 and 4: a
// schema says nothing about whether the answer is true (slide 26).
//
// Each check returns null when it passes, or a short clause that finishes the sentence
// "The assistant's answer could not be checked: ...". Plain functions, no Express, no database.
import { LABELS, type IntakeAnswer, type Urgency } from './intakeSchema.ts'
import type { Patient } from '../src/lib/types.ts'

/** The first check. Returns the answer when the text has the right shape, otherwise null. */
export function parseShape(text: string): IntakeAnswer | null {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return null
  }
  if (!isRecord(value)) return null
  const a = value
  const stringOrNull = (v: unknown) => v === null || typeof v === 'string'
  const listOrNull = (v: unknown, item: (x: unknown) => boolean) => v === null || (Array.isArray(v) && v.every(item))
  const ok =
    stringOrNull(a.reason_for_visit) &&
    listOrNull(a.symptoms, (s) => typeof s === 'string') &&
    listOrNull(a.medications, (m) => isRecord(m) && typeof m.name === 'string' && stringOrNull(m.dose) && stringOrNull(m.note)) &&
    listOrNull(a.allergies, (x) => isRecord(x) && typeof x.name === 'string' && stringOrNull(x.reaction)) &&
    typeof a.urgency_reason === 'string' &&
    typeof a.urgency === 'string'
  return ok ? (a as unknown as IntakeAnswer) : null
}

/** The second check: the label is one of the three words, spelled exactly. */
export function checkAllowedValues(answer: IntakeAnswer): string | null {
  return (LABELS as readonly string[]).includes(answer.urgency) ? null : `the label "${answer.urgency}" is not one of urgent, soon or routine`
}

/**
 * The third check, and the strongest: every name the answer gives must appear in the text of the
 * form that was sent. A medication the form does not mention was invented by the model, and this
 * is how ordinary code can see that. Case does not matter; the words do.
 */
export function checkSource(answer: IntakeAnswer, formText: string): string | null {
  const form = formText.toLowerCase()
  const missing = (name: string) => !form.includes(name.trim().toLowerCase())
  const medication = answer.medications?.find((m) => missing(m.name))
  if (medication) return `it names a medication that is not on the form (${medication.name})`
  const allergy = answer.allergies?.find((x) => missing(x.name))
  if (allergy) return `it names an allergy that is not on the form (${allergy.name})`
  const symptom = answer.symptoms?.find((s) => missing(s))
  if (symptom) return `it names a symptom that is not on the form (${symptom})`
  return null
}

/** The fourth check: the reason is one sentence, and no list is longer than the form could support. */
export function checkSize(answer: IntakeAnswer, patient: Patient): string | null {
  // A sentence ends at a period, question mark or exclamation mark followed by a space or the end.
  // A period inside a quotation, as in "Forgot it yesterday." followed by more words, does not count.
  const sentenceEnds = (answer.urgency_reason.match(/[.!?](\s|$)/g) ?? []).length
  if (answer.urgency_reason.trim().length === 0) return 'the reason is empty'
  if (sentenceEnds > 1 || answer.urgency_reason.length > 300) return 'the reason is longer than one sentence'
  const form = patient.intake
  if ((answer.medications?.length ?? 0) > form.medications.length) return 'it lists more medications than the form has'
  if ((answer.allergies?.length ?? 0) > form.allergies.length) return 'it lists more allergies than the form has'
  if ((answer.symptoms?.length ?? 0) > form.symptoms.length) return 'it lists more symptoms than the form has checked'
  return null
}

/** Checks 2, 3 and 4 in order. The first one that fails names itself; the flag is shown only when all pass. */
export function checkAnswer(answer: IntakeAnswer, patient: Patient, formText: string): { ok: true; urgency: Urgency } | { ok: false; reason: string } {
  const failed = checkAllowedValues(answer) ?? checkSource(answer, formText) ?? checkSize(answer, patient)
  return failed ? { ok: false, reason: failed } : { ok: true, urgency: answer.urgency }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
