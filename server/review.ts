// NEW IN WEEK 4. This file did not exist before.
//
// The Intake review feature: the Week 4 lesson, as one handler. It has the same shape as
// summarize.ts, so you can read the two side by side. The jobs:
//   1. refuse bad input
//   2. refuse to run without a key
//   3. find the visit in the database
//   4. build the text the model will read (formText.ts leaves the identifying details out)
//   5. call the model through callModel with the chosen prompt version and its settings
//   6. for the structured version, check the answer and choose one of three endings (slide 27):
//        the shape is wrong         -> show nothing from the model, give a plain message
//        the shape is right but a
//        check fails                -> show the flags without the label, say it could not be checked
//        every check passes         -> show the flags and the label, as a suggestion for the nurse
//      for versions 1 to 3, return the model's text for a person to read; code cannot check prose
//   7. return only what the page needs
//
// This is the path for every new feature in this app: one prompt, one call to callModel, one
// checked answer, one small card. The README's "Starting a new feature" lists the files to copy.
import { callModel, type CallLimits } from './callModel.ts'
import { formText } from './formText.ts'
import type { Generated } from './gemini.ts'
import type { RetryDeps } from './retry.ts'
import { checkAnswer, parseShape } from './reviewChecks.ts'
import { readPrompt, VERSIONS, type ReviewVersion } from './reviewVersions.ts'
import { MAX_FORM_CHARS, type Result, type Visit } from './summarize.ts'
import type { UsageRecord } from './usage.ts'

/** Everything the handler needs from the outside world, so the tests can hand it fakes. */
export type Deps = {
  /** Looks a visit up by the form's id. index.ts wires this to the database. */
  findVisit: (formId: number) => Visit | undefined
  apiKey: string | undefined
  model: string
  /** Which of the four prompts to use. The teaching control in Settings chooses; 4 is the app's own. */
  version: ReviewVersion
  generate: (apiKey: string, model: string, system: string, input: string, limits: CallLimits) => Promise<Generated>
  record: (row: UsageRecord) => void
  retry?: RetryDeps
}

/** The sentences the nurse sees when the answer cannot be used. Kept here so the tests can quote them. */
export const MESSAGES = {
  wrongShape: "The assistant's answer did not have the expected shape, so nothing from it is shown. Try again in a moment, and read the form as usual.",
  unchecked: (reason: string) => `The assistant's answer could not be checked: ${reason}. Read the form as usual.`,
}

/** Checks the request, asks the model with the chosen prompt, checks the answer and shapes the reply. Never throws. */
export async function review(payload: unknown, deps: Deps): Promise<Result> {
  // Job 1: refuse bad input. The page sends the form's id and nothing else.
  const formId = (payload as { formId?: unknown } | null)?.formId
  if (typeof formId !== 'number' || !Number.isInteger(formId) || formId <= 0) {
    return { status: 400, body: { error: 'The request did not say which visit to review.' } }
  }

  // Job 2: no key, no call.
  if (!deps.apiKey) {
    return { status: 503, body: { error: 'No Gemini key is saved yet. Open Settings and add one to use the assistant.' } }
  }

  // Job 3: the server looks the visit up itself. The page sent only an id.
  const found = deps.findVisit(formId)
  if (!found) return { status: 404, body: { error: 'That visit is not in the database.' } }

  // Job 4: the form as text, identifying details left out. This is the only input the model reads.
  const text = formText(found.patient, found.visit)
  if (text.length > MAX_FORM_CHARS) return { status: 400, body: { error: 'The form text is too long to review.' } }

  // Job 5: one call, through callModel, with this version's prompt and settings. The prompt is the
  // system instruction and the form is the input: two pieces of text from two very different places.
  const version = VERSIONS[deps.version]
  const call = await callModel(version.feature, readPrompt(version.version), text, version.limits, {
    apiKey: deps.apiKey,
    model: deps.model,
    generate: deps.generate,
    record: deps.record,
    retry: deps.retry,
  })
  if (!call.ok) return { status: call.status, body: { error: call.error, attempts: call.attempts } }
  const numbers = { usage: call.usage, seconds: call.seconds, attempts: call.attempts }

  // Versions 1 to 3 answer in prose. A person can read it; code cannot check it, so there is no label.
  if (!version.structured) {
    return { status: 200, body: { version: version.version, text: call.text, ...numbers } }
  }

  // Job 6: the two questions of slide 27, in order.
  // First question: is it valid JSON that fits the schema? If not, nothing from the model is shown.
  const answer = parseShape(call.text)
  if (!answer) {
    console.error(`Intake review: the answer did not fit the schema. ${call.text.slice(0, 200)}`)
    return { status: 502, body: { error: MESSAGES.wrongShape, attempts: call.attempts } }
  }
  // Second question: do the values pass our own checks? If not, the flags are shown without the label.
  const checked = checkAnswer(answer, text)
  if (!checked.ok) {
    return { status: 200, body: { version: 4, review: { flags: answer.flags }, label: null, unchecked: MESSAGES.unchecked(checked.reason), ...numbers } }
  }

  // Job 7: every check passed. The label is a suggestion with its reason; the nurse confirms or sets it aside.
  return { status: 200, body: { version: 4, review: { flags: answer.flags }, label: { urgency: checked.urgency, reason: answer.urgency_reason }, ...numbers } }
}
