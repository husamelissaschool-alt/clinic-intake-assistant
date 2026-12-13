// NEW IN WEEK 5. This file did not exist before.
//
// The browser side of Ask about this patient: three requests to our own server. Notice, again,
// what is NOT here: no prompt, no model name, no key, not even the form or the earlier questions.
// The page sends the visit's id and the new question. The server reads the conversation from its
// database and decides what the model is sent.
//
// The answer does not come back as one JSON object. The server sends one JSON object per line
// while the answer is being written, so this file reads the response a chunk at a time, cuts it
// into lines, and hands each piece of text to the card as soon as it arrives.

/** One saved message, as the server stores it. */
export type ChatMessage = {
  id: number
  role: 'nurse' | 'assistant'
  text: string
  at: string
  /** True for an answer that quotes words that are not on the form. */
  unchecked: boolean
  inputTokens: number
  outputTokens: number
  seconds: number
  // ── Week 7 ────────────────────────────────────────────────────────────────────────────────────
  /** How many past visits the answer looked up. null when the model did not ask for them. */
  pastVisits: number | null
  // ── end Week 7 ────────────────────────────────────────────────────────────────────────────────
}

/** What the last line of a finished answer carries. */
export type AnswerDone = {
  usage: { inputTokens: number; outputTokens: number; totalTokens: number }
  seconds: number
  attempts: number
  unchecked: boolean
  /** How many earlier exchanges the server sent with the question (the History sent setting). */
  exchangesSent: number
  pastVisits: number | null // Week 7
}

/** A failure the card shows under the question. `stopped` is true when part of the answer had arrived. */
export class AskError extends Error {
  stopped: boolean
  constructor(message: string, stopped = false) {
    super(message)
    this.stopped = stopped
  }
}

const UNREACHABLE = 'Could not reach the server. Is npm run dev still running?'

/** The visit's conversation so far, oldest first. */
export async function loadChat(formId: number): Promise<ChatMessage[]> {
  const response = await fetch(`/api/chat/${formId}`).catch(() => null)
  if (!response?.ok) throw new Error('Could not load the conversation.')
  return ((await response.json()) as { messages: ChatMessage[] }).messages
}

/**
 * Asks one question. Each piece of the answer is passed to `onText` as it arrives. Resolves with
 * the numbers when the answer is finished and saved; throws an AskError with a short, safe message
 * when it is refused or fails. Week 7: `onLookup` is called when our server has read the past visits
 * for the model, before the answer that uses them starts.
 */
export async function askQuestion(formId: number, question: string, onText: (piece: string) => void, onLookup: (pastVisits: number) => void): Promise<AnswerDone> {
  let response: Response
  try {
    response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ formId, question }),
    })
  } catch {
    throw new AskError(UNREACHABLE)
  }
  // A refusal (no key, an empty question, an unknown visit) comes back at once as ordinary JSON.
  if (!response.ok || !response.body) {
    const data = await response.json().catch(() => null)
    throw new AskError(typeof data?.error === 'string' ? data.error : 'The assistant could not be reached. Try again in a moment.')
  }

  // Read the lines as they come. A chunk can end in the middle of a line, so the unfinished end
  // waits in `pending` for the next chunk.
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let pending = ''
  let received = false
  for (;;) {
    let chunk: ReadableStreamReadResult<Uint8Array>
    try {
      chunk = await reader.read()
    } catch {
      throw new AskError(received ? 'The answer stopped partway. Ask again.' : UNREACHABLE, received)
    }
    if (chunk.done) break
    pending += decoder.decode(chunk.value, { stream: true })
    let end: number
    while ((end = pending.indexOf('\n')) !== -1) {
      const line = JSON.parse(pending.slice(0, end))
      pending = pending.slice(end + 1)
      if (line.type === 'text') {
        received = true
        onText(line.text)
      }
      if (line.type === 'lookup') onLookup(line.pastVisits) // Week 7
      if (line.type === 'done') return line as AnswerDone
      if (line.type === 'error') throw new AskError(line.error, Boolean(line.stopped))
    }
  }
  // The server always ends with a done or an error line. Without one, the connection was cut.
  throw new AskError(received ? 'The answer stopped partway. Ask again.' : UNREACHABLE, received)
}

/** Start over: deletes the visit's conversation on the server. */
export async function startOver(formId: number): Promise<void> {
  const response = await fetch(`/api/chat/${formId}`, { method: 'DELETE' }).catch(() => null)
  if (!response?.ok) throw new Error('Could not clear the conversation.')
}
