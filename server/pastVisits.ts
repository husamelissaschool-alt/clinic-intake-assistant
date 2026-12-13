// NEW IN WEEK 7. This file did not exist before.
//
// The chat's one tool: get_past_visits. A tool is two things, and they are both here. The first is
// a description the model reads, sent with the question: a name, when to use it, and what it
// needs. The second is an ordinary function that our code runs. The model never runs anything. It
// answers "please call get_past_visits", and chat.ts decides to do it, runs the function below,
// and sends the result back with a second call.
//
// The tool takes no arguments, on purpose. The server already knows which patient is open, so the
// model has nothing to fill in, and no question can make it fetch another patient's record.
import { longDate } from '../src/lib/format.ts'
import { formText } from './formText.ts'
import type { ModelStep, Tool, ToolRequest } from './gemini.ts'
import type { Visit } from './summarize.ts'

/** What the model is told about the tool. The description is a prompt: it decides when the tool is used. */
export const PAST_VISITS_TOOL: Tool = {
  type: 'function',
  name: 'get_past_visits',
  description:
    "Returns this patient's earlier visits to the clinic, newest first: the intake form of each one, with the vitals and the nurse's note. " +
    'Call it when the question is about an earlier visit, or compares this visit with one before it.',
  parameters: { type: 'object', properties: {} },
}

/**
 * The function itself: the visits before the one on screen, as text, and how many there are. Each
 * is the same form text a summary is made from (formText.ts), under its date. The patient's name
 * and phone are not repeated: the form the model already has carries them.
 */
export function pastVisits({ patient, visit }: Visit): { count: number; text: string } {
  const earlier = patient.visits.filter((v) => v.visit_date < visit.visit_date)
  if (earlier.length === 0) return { count: 0, text: 'This patient has no earlier visits.' }
  const text = earlier.map((v) => `Visit on ${longDate(v.visit_date)}\n${formText(patient, v)}`).join('\n\n')
  return { count: earlier.length, text }
}

/**
 * What goes back to the model: its own steps, exactly as they arrived, then the result with the id
 * of the request it answers. The model remembers nothing between calls, so it has to be shown its
 * own request again, and Google refuses the call if a step was changed.
 */
export function toolResultSteps(request: ToolRequest, text: string): ModelStep[] {
  return [...request.steps, { type: 'function_result', name: request.name, call_id: request.callId, result: [{ type: 'text', text }] }]
}
