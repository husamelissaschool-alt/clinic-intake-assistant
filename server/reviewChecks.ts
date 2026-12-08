// NEW IN WEEK 4. This file did not exist before.
//
// What our code does with a review answer before a nurse sees any of it. Four checks, and none of
// them needs AI. They are the four of the week's slide 28:
//   1. the shape:          the text parses as JSON, every required field is present, each has the right type
//   2. the allowed values: the urgency is exactly one of the three labels
//   3. the source:         every passage a flag rests on, and every passage the reason puts in quotation
//                          marks, appears in the form text that was sent
//   4. the size:           the reason is one sentence, each flag is one sentence with one to three
//                          passages, and there are at most four flags
//
// The schema in the request already asks the provider for 1 and 2. We check anyway, because a
// provider can change and a call can be cut off (slide 27). Only our code can ask 3 and 4: a
// schema says nothing about whether the answer is true (slide 26). The source check is the one
// that matters most. A flag that quotes words the form does not contain was invented, and this is
// how ordinary code can see that.
//
// Each check returns null when it passes, or a short clause that finishes the sentence
// "The assistant's answer could not be checked: ...". Plain functions, no Express, no database.
import { LABELS, type ReviewAnswer, type Urgency } from './reviewSchema.ts'

/** The first check. Returns the answer when the text has the right shape, otherwise null. */
export function parseShape(text: string): ReviewAnswer | null {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return null
  }
  if (!isRecord(value)) return null
  const a = value
  const isFlag = (f: unknown) =>
    isRecord(f) && typeof f.finding === 'string' && Array.isArray(f.from_the_form) && f.from_the_form.every((q) => typeof q === 'string')
  const ok =
    (a.flags === null || (Array.isArray(a.flags) && a.flags.every(isFlag))) &&
    typeof a.urgency_reason === 'string' &&
    typeof a.urgency === 'string'
  return ok ? (a as unknown as ReviewAnswer) : null
}

/** The second check: the label is one of the three words, spelled exactly. */
export function checkAllowedValues(answer: ReviewAnswer): string | null {
  return (LABELS as readonly string[]).includes(answer.urgency) ? null : `the label "${answer.urgency}" is not one of urgent, soon or routine`
}

/**
 * Makes two pieces of text comparable: one case, straight quotation marks in place of curly
 * ones, and one space between words. The model may change any of these; the words it may not.
 */
export function normalize(text: string): string {
  return text.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, ' ').trim()
}

/** The passages a sentence puts in quotation marks. */
export function quotedPassages(sentence: string): string[] {
  return [...normalize(sentence).matchAll(/"([^"]+)"/g)].map((m) => m[1].trim()).filter(Boolean)
}

/**
 * The third check, and the strongest: every passage the answer rests on must appear in the text
 * of the form that was sent. The flags carry their passages as a list; the reason carries them
 * in quotation marks. A passage the form does not contain was invented by the model.
 */
export function checkSource(answer: ReviewAnswer, formText: string): string | null {
  const form = normalize(formText)
  const missing = (passage: string) => !form.includes(normalize(passage))
  for (const flag of answer.flags ?? []) {
    const invented = flag.from_the_form.find(missing)
    if (invented !== undefined) return `a flag quotes words that are not on the form ("${invented}")`
  }
  const quoted = quotedPassages(answer.urgency_reason)
  if (quoted.length === 0) return 'the reason does not quote the form'
  const invented = quoted.find(missing)
  if (invented !== undefined) return `the reason quotes words that are not on the form ("${invented}")`
  return null
}

/**
 * The fourth check: the reason is one sentence, each flag is one sentence with one to three
 * passages, and there are at most four flags. A sentence ends at a period, question mark or
 * exclamation mark followed by a space or the end. What sits inside quotation marks is not
 * counted, so a period copied from the form, as in "Forgot it yesterday.", does not end anything.
 */
export function checkSize(answer: ReviewAnswer): string | null {
  const oneSentence = (s: string) => {
    const outsideQuotes = normalize(s).replace(/"[^"]*"/g, '""')
    return (outsideQuotes.match(/[.!?](\s|$)/g) ?? []).length <= 1 && s.length <= 300
  }
  if (answer.urgency_reason.trim().length === 0) return 'the reason is empty'
  if (!oneSentence(answer.urgency_reason)) return 'the reason is longer than one sentence'
  if ((answer.flags?.length ?? 0) > 4) return 'it has more than four flags'
  for (const flag of answer.flags ?? []) {
    if (flag.finding.trim().length === 0) return 'a flag is empty'
    if (!oneSentence(flag.finding)) return 'a flag is longer than one sentence'
    if (flag.from_the_form.length === 0) return 'a flag has no quote from the form'
    if (flag.from_the_form.length > 3) return 'a flag has more than three quotes from the form'
  }
  return null
}

/** Checks 2, 3 and 4 in order. The first one that fails names itself; the label is shown only when all pass. */
export function checkAnswer(answer: ReviewAnswer, formText: string): { ok: true; urgency: Urgency } | { ok: false; reason: string } {
  const failed = checkAllowedValues(answer) ?? checkSource(answer, formText) ?? checkSize(answer)
  return failed ? { ok: false, reason: failed } : { ok: true, urgency: answer.urgency }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
