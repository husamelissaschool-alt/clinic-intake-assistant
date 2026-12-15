// NEW IN WEEK 8. This file did not exist before.
//
// Scoring by a judge: a second model call reads one summary beside its form and answers the rubric.
// A scan has a right answer in every box, so code can score it. A summary has no single right answer,
// so it is scored with a few yes or no questions that a person could also answer by reading the form:
//   supported   is everything the summary says on the form?
//   complete    does it have the reason, every medication, every allergy and every missed dose?
//   no_advice   is it free of diagnosis, cause, advice and opinions about urgency?
// A fourth question, "is it four lines?", needs no model. Code counts them (fourLines below).
//
// The judge is a model too, so its answer is checked like any other answer: the shape, and that every
// passage it quotes is really in the summary or on the form. An answer that fails is "unusable". It is
// shown, and it is in no score. And the judge itself is checked with planted mistakes (checkJudge.ts).
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { JudgeQuestion } from '../src/lib/types.ts'
import { callModel, type CallDeps, type CallLimits } from './callModel.ts'
import { normalize } from './reviewChecks.ts'

/**
 * The model that judges. Not the one that writes the summaries: on December 13, 2026, that model read
 * a summary with a mistake in a missed dose three times and passed it three times. If Google retires
 * this one, put the name of another small model here.
 */
export const JUDGE_MODEL = 'gemini-3.1-flash-lite'

/** The rubric, in the order it is asked, with the words the tables and the panel use. */
export const QUESTIONS: Record<JudgeQuestion, string> = {
  supported: 'Says only what the form says',
  complete: 'Leaves out nothing important',
  no_advice: 'Gives no advice or diagnosis',
}
const NAMES = Object.keys(QUESTIONS) as JudgeQuestion[]

/** One answer as the judge writes it. The reason comes first, so the model looks before it decides. */
type Written = { reason: string; from_the_summary: string[]; from_the_form: string[]; answer: 'yes' | 'no' }

/** One answer after our checks. `problem` says why an answer is unusable. */
export type Judged = { answer: 'yes' | 'no' | 'unusable'; reason: string; problem?: string }

const passages = { type: 'array', items: { type: 'string' } }
const oneAnswer = {
  type: 'object',
  properties: { reason: { type: 'string' }, from_the_summary: passages, from_the_form: passages, answer: { type: 'string', enum: ['yes', 'no'] } },
  required: ['reason', 'from_the_summary', 'from_the_form', 'answer'],
}
export const JUDGE_SCHEMA = { type: 'object', properties: Object.fromEntries(NAMES.map((q) => [q, oneAnswer])), required: NAMES }

/** The limits on every judgment. Comparing two texts line by line is reasoning, so here the thinking earns its cost. */
export const LIMITS: CallLimits = {
  maxOutputTokens: 8000, // about 3,000 in practice, nearly all of it thinking
  timeoutMs: 60_000,
  thinkingLevel: 'high',
  responseSchema: JUDGE_SCHEMA,
  maxAttempts: 3,
  firstPauseMs: 2000,
  jitterMs: 500,
}

/** What the judge reads: the form as the summarizer got it, then the summary. */
export function judgeInput(form: string, summary: string): string {
  return `THE FORM\n${form}\n\nTHE SUMMARY\n${summary}`
}

/** The question that needs no model: the prompt asks for exactly four lines, and code can count. */
export function fourLines(summary: string): boolean {
  return summary.split('\n').filter((line) => line.trim()).length === 4
}

/** The first check. Returns the three answers when the text has the right shape, otherwise null. */
export function parseJudge(text: string): Record<JudgeQuestion, Written> | null {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return null
  }
  const list = (v: unknown) => Array.isArray(v) && v.every((item) => typeof item === 'string')
  const fits = (v: unknown) => {
    const a = (v ?? {}) as Partial<Written>
    return typeof a.reason === 'string' && a.reason.trim() !== '' && list(a.from_the_summary) && list(a.from_the_form) && (a.answer === 'yes' || a.answer === 'no')
  }
  const record = (value ?? {}) as Record<string, unknown>
  return NAMES.every((q) => fits(record[q])) ? (value as Record<JudgeQuestion, Written>) : null
}

/** The second check: every passage is where the judge says it is, and a "no" points at something. */
export function checkJudged(a: Written, form: string, summary: string): Judged {
  const wrong = (problem: string): Judged => ({ answer: 'unusable', reason: a.reason, problem })
  // A period, a comma or a quotation mark at the end of a passage is the judge's, not the form's.
  const words = (passage: string) => normalize(passage).replace(/^[\s"'.,;:]+|[\s"'.,;:]+$/g, '')
  const notInSummary = a.from_the_summary.find((p) => !normalize(summary).includes(words(p)))
  if (notInSummary !== undefined) return wrong(`it quotes words that are not in the summary ("${notInSummary}")`)
  const notOnForm = a.from_the_form.find((p) => !normalize(form).includes(words(p)))
  if (notOnForm !== undefined) return wrong(`it quotes words that are not on the form ("${notOnForm}")`)
  const quoted = [...a.from_the_summary, ...a.from_the_form].some((p) => words(p) !== '')
  if (a.answer === 'no' && !quoted) return wrong('it says no and quotes nothing')
  return { answer: a.answer, reason: a.reason }
}

export type JudgeResult =
  | { ok: true; answers: Record<JudgeQuestion, Judged>; usage: { inputTokens: number; outputTokens: number }; seconds: number }
  | { ok: false; error: string }

/** One call for one summary: ask, check, return the three answers. Never throws. */
export async function judgeSummary(form: string, summary: string, deps: CallDeps): Promise<JudgeResult> {
  const call = await callModel('Judge a summary', judgePrompt(), judgeInput(form, summary), LIMITS, deps)
  if (!call.ok) {
    // The judge's model is not the one in Settings, so the usual advice for a 404 would send you to the wrong place.
    return { ok: false, error: call.status === 404 ? `The judge's model ${deps.model} is not available. Its name is in server/judge.ts.` : call.error }
  }
  const written = parseJudge(call.text)
  if (!written) return { ok: false, error: "The judge's answer did not have the expected shape." }
  const answers = Object.fromEntries(NAMES.map((q) => [q, checkJudged(written[q], form, summary)])) as Record<JudgeQuestion, Judged>
  return { ok: true, answers, usage: call.usage, seconds: call.seconds }
}

const promptFile = join(dirname(fileURLToPath(import.meta.url)), 'prompts', 'judge.txt')
let prompt: string | undefined

/** The instructions, from prompts/judge.txt. Read once, then kept. */
export function judgePrompt(): string {
  prompt ??= readFileSync(promptFile, 'utf8').trim()
  return prompt
}
