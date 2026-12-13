// NEW IN WEEK 5. This file did not exist before.
//
// Ask about this patient: the Week 5 feature. It has the jobs of summarize.ts and review.ts, in the
// same order, with two new ones in the middle:
//   1. refuse bad input
//   2. refuse to run without a key
//   3. find the visit in the database
//   4. build the text the model will read: the form, with who the patient is (formTextWithDetails)
//   5. NEW: read the conversation so far from the database, and keep as much of it as the History
//      sent setting allows (chatHistory.ts)
//   6. call the model through streamModel, and pass each piece of the answer to the page as it arrives
//   7. NEW: check the finished answer, save the question and the answer together, and send the
//      numbers last
//
// A streamed answer is on the nurse's screen before our code has seen all of it. So the checks
// that Week 4 ran before showing anything can only run afterwards here, and can only mark the
// answer, not hold it back. That is the price of streaming, and the card says so when it applies.
//
// Week 7 gives the model one tool, get_past_visits (pastVisits.ts). Job 6 can then take two calls: the
// model asks for the past visits, our code reads them, and a second call answers. Every Week 7
// change sits between a "Week 7" and an "end Week 7" marker.
//
// checkQuestion() does jobs 1 to 4 and answers right away if something is wrong. answer() does
// the rest and writes its lines one by one. index.ts sends them to the page as they are written.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { streamModel, type StreamDeps, type StreamLimits } from './callModel.ts'
import { buildInput, exchangesToSend, toExchanges } from './chatHistory.ts'
import type { AnswerNumbers, ChatMessage } from './db.ts'
import { formTextWithDetails } from './formText.ts'
import type { Generated } from './gemini.ts'
import { normalize, quotedPassages } from './reviewChecks.ts'
import type { ChatHistorySetting } from './settings.ts'
import { MAX_FORM_CHARS, type Result, type Visit } from './summarize.ts'
// ── Week 7 ──────────────────────────────────────────────────────────────────────────────────────
import type { ModelStep, Step } from './gemini.ts'
import { PAST_VISITS_TOOL, pastVisits, toolResultSteps } from './pastVisits.ts'
// ── end Week 7 ──────────────────────────────────────────────────────────────────────────────────

/** The limits on every question, written where a reviewer can read them. */
export const LIMITS: StreamLimits = {
  maxOutputTokens: 600, // four sentences need far less; a ceiling, not a target
  firstPieceMs: 15_000, // the model reads the form and the conversation before the first word
  totalMs: 45_000, // the whole answer, first word to last
  thinkingLevel: 'minimal', // a question about what the form says needs reading, not reasoning
  maxAttempts: 3, // Week 3's rule, but only before the first piece has been shown (callModel.ts)
  firstPauseMs: 1000,
  jitterMs: 500,
}

/** A question longer than this is refused before it costs anything. */
export const MAX_QUESTION_CHARS = 500

/** The sentences the nurse may see. Kept here so the tests can quote them. */
export const MESSAGES = {
  noVisit: 'The request did not say which visit to ask about.',
  noQuestion: 'Type a question first.',
  tooLong: `Keep the question under ${MAX_QUESTION_CHARS} characters.`,
  unchecked: 'This answer quotes words that are not on the form. Check the form.',
  unknownTool: 'The assistant asked for something this app does not have. Ask again in other words.', // Week 7
}

/** Everything the feature needs from the outside world, so the tests can hand it fakes. */
export type Deps = Omit<StreamDeps, 'apiKey'> & {
  findVisit: (formId: number) => Visit | undefined
  apiKey: string | undefined
  /** The History sent setting: how much of the conversation goes with the question. */
  history: ChatHistorySetting
  listChat: (formId: number) => ChatMessage[]
  addExchange: (formId: number, question: string, answer: string, numbers: AnswerNumbers) => void
}

/** One line of what the page receives. Text pieces first, then exactly one done or error line. */
export type Line =
  | { type: 'text'; text: string }
  | { type: 'done'; usage: Generated['usage']; seconds: number; attempts: number; unchecked: boolean; exchangesSent: number; pastVisits: number | null }
  | { type: 'lookup'; pastVisits: number } // Week 7: the past visits were read; a second call is on its way
  | { type: 'error'; error: string; stopped: boolean; attempts: number }

/** A question that passed jobs 1 to 4, ready to send. */
export type Question = { formId: number; question: string; form: string; found: Visit /* Week 7: whose past visits a lookup reads */ }

/** Jobs 1 to 4. Either a refusal to send straight back, or the question and the form text. */
export function checkQuestion(payload: unknown, deps: Pick<Deps, 'apiKey' | 'findVisit'>): { ok: false; result: Result } | { ok: true; value: Question } {
  const refuse = (status: number, error: string) => ({ ok: false as const, result: { status, body: { error } } })
  // Job 1: refuse bad input. The page sends the form's id and the question, nothing else.
  const body = payload as { formId?: unknown; question?: unknown } | null
  const formId = body?.formId
  if (typeof formId !== 'number' || !Number.isInteger(formId) || formId <= 0) return refuse(400, MESSAGES.noVisit)
  const question = typeof body?.question === 'string' ? body.question.trim() : ''
  if (!question) return refuse(400, MESSAGES.noQuestion)
  if (question.length > MAX_QUESTION_CHARS) return refuse(400, MESSAGES.tooLong)

  // Job 2: no key, no call.
  if (!deps.apiKey) return refuse(503, 'No Gemini key is saved yet. Open Settings and add one to use the assistant.')

  // Job 3: the server looks the visit up itself.
  const found = deps.findVisit(formId)
  if (!found) return refuse(404, 'That visit is not in the database.')

  // Job 4: the form as text, with who the patient is: the nurse asks about the name, the phone,
  // the insurance. See formTextWithDetails().
  const form = formTextWithDetails(found.patient, found.visit)
  if (form.length > MAX_FORM_CHARS) return refuse(400, 'The form text is too long to ask about.')
  return { ok: true, value: { formId, question, form, found } }
}

/** Jobs 5 to 7. Writes the answer's pieces as they arrive, then one last line. Never throws. */
export async function answer(q: Question, deps: Deps, write: (line: Line) => void): Promise<void> {
  // Job 5: the conversation is ours. Read it back and keep what the setting allows.
  const earlier = exchangesToSend(toExchanges(deps.listChat(q.formId)), deps.history)
  const input = buildInput(q.form, earlier, q.question)

  // Job 6: one streamed call. Each piece goes to the page the moment it arrives.
  // ── Week 7 ────────────────────────────────────────────────────────────────────────────────────
  // The call is now a small function, because a question can take two of them.
  const ask = (steps: (Step | ModelStep)[], limits: StreamLimits) =>
    streamModel('Ask about this patient', readChatPrompt(), steps, limits, (piece) => write({ type: 'text', text: piece }), {
      ...deps,
      apiKey: deps.apiKey ?? '',
    })
  // The first call offers the tool. The model answers, as in Week 5, or asks for the past visits.
  let call = await ask(input, { ...LIMITS, tools: [PAST_VISITS_TOOL] })
  let lookup: ReturnType<typeof pastVisits> | null = null
  const firstCall = call.ok && call.toolRequest ? call : null
  if (firstCall?.toolRequest) {
    // A tool call is a request, not an action. Our code checks what was asked for and runs it.
    if (firstCall.toolRequest.name !== PAST_VISITS_TOOL.name) {
      write({ type: 'error', error: MESSAGES.unknownTool, stopped: false, attempts: firstCall.attempts })
      return
    }
    lookup = pastVisits(q.found)
    write({ type: 'lookup', pastVisits: lookup.count })
    // The second call carries the result and no tool, so the model can only answer: one lookup per question.
    call = await ask([...input, ...toolResultSteps(firstCall.toolRequest, lookup.text)], LIMITS)
  }
  // ── end Week 7 ────────────────────────────────────────────────────────────────────────────────
  if (!call.ok) {
    // Nothing is saved: the conversation the model is sent next time never holds half an answer.
    write({ type: 'error', error: call.error, stopped: call.stopped, attempts: call.attempts })
    return
  }

  // Job 7: the source check from Week 4, after the fact. Then the exchange is saved, both halves together.
  // Week 7: after a lookup, the words may also come from the past visits, and the numbers are those of both calls.
  const unchecked = quotesOffTheForm(call.text, lookup ? `${q.form}\n${lookup.text}` : q.form).length > 0
  const usage = firstCall ? addUsage(firstCall.usage, call.usage) : call.usage
  const seconds = firstCall ? Math.round((firstCall.seconds + call.seconds) * 10) / 10 : call.seconds
  const pastVisitsRead = lookup ? lookup.count : null
  deps.addExchange(q.formId, q.question, call.text, {
    unchecked,
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    seconds,
    pastVisits: pastVisitsRead,
  })
  write({ type: 'done', usage, seconds, attempts: call.attempts, unchecked, exchangesSent: earlier.length, pastVisits: pastVisitsRead })
}

/**
 * The passages an answer puts in quotation marks that are not on the form. Empty when every quote
 * is on the form, and also when the answer quotes nothing: "The form does not say." is a good answer.
 */
export function quotesOffTheForm(answerText: string, form: string): string[] {
  const onForm = normalize(form)
  // A period or comma just inside the closing quotation mark is punctuation, not the form's words.
  return quotedPassages(answerText).filter((passage) => !onForm.includes(passage.replace(/[.,;:!?]+$/, '')))
}

// ── Week 7 ──────────────────────────────────────────────────────────────────────────────────────
/** What two calls cost together. */
function addUsage(a: Generated['usage'], b: Generated['usage']): Generated['usage'] {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    totalTokens: a.totalTokens + b.totalTokens,
    thoughtTokens: (a.thoughtTokens ?? 0) + (b.thoughtTokens ?? 0),
  }
}
// ── end Week 7 ──────────────────────────────────────────────────────────────────────────────────

const promptFile = join(dirname(fileURLToPath(import.meta.url)), 'prompts', 'chat.txt')
let prompt: string | undefined

/** The instructions, from prompts/chat.txt. Read once, then kept. */
export function readChatPrompt(): string {
  prompt ??= readFileSync(promptFile, 'utf8').trim()
  return prompt
}
