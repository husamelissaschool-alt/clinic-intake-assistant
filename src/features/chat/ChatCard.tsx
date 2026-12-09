// NEW IN WEEK 5. This file did not exist before.
//
// The card for Ask about this patient: the conversation about one visit, and a box for the next
// question. Four rules shape it:
//   - The conversation comes from the server's database, so a refresh shows the same one.
//   - An answer appears as it is written. While nothing has arrived, a turning circle says so.
//   - Everything the model wrote is marked AI generated, and an answer that quotes words that are
//     not on the form says so under it. The check runs after the answer, because the answer was on
//     screen before our code had all of it.
//   - Under each answer, what it cost. "Tokens in" grows with every question, because every
//     question carries the whole conversation before it.
//   - The nurse can hide the conversation to keep the page short. Hiding changes only the screen:
//     the conversation is still saved and still sent with the next question. Asking shows it again.
//
// App.tsx gives each visit its own card (key={visit.id}), so switching visits shows that visit's
// conversation and nothing carries over.
import { useEffect, useState, type FormEvent } from 'react'
import { askQuestion, AskError, loadChat, startOver, type ChatMessage } from './chat'

type Props = {
  formId: number
  /** True when no Gemini key is saved: the box stays, the Ask button is off. */
  noKey: boolean
}

/** The question being answered right now, and what has arrived of its answer. */
type Live = { question: string; text: string }
/** A question whose answer failed: what arrived of it, if anything, and the message. Not saved. */
type Failed = { question: string; text: string; error: string }

const UNCHECKED = 'This answer quotes words that are not on the form. Check the form.'

export function ChatCard({ formId, noKey }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [loadError, setLoadError] = useState('')
  const [question, setQuestion] = useState('')
  const [live, setLive] = useState<Live | null>(null)
  const [failed, setFailed] = useState<Failed | null>(null)
  const [hidden, setHidden] = useState(false)
  const questions = messages.filter((m) => m.role === 'nurse').length

  // Read the conversation once, when the card appears for this visit.
  useEffect(() => {
    loadChat(formId).then(setMessages).catch((e: Error) => setLoadError(e.message))
  }, [formId])

  /** Runs when the nurse presses Ask. One request; the answer is shown a piece at a time. */
  async function ask(e: FormEvent) {
    e.preventDefault()
    const q = question.trim()
    if (!q || live) return
    setFailed(null)
    setHidden(false) // the answer is about to appear, so the conversation shows again
    setLive({ question: q, text: '' })
    setQuestion('')
    let arrived = ''
    try {
      await askQuestion(formId, q, (piece) => {
        arrived += piece
        setLive({ question: q, text: arrived })
      })
      // The server saved the exchange. Read the conversation back, so what is on screen is what is stored.
      setMessages(await loadChat(formId))
    } catch (err) {
      const stopped = err instanceof AskError && err.stopped
      setFailed({ question: q, text: stopped ? arrived : '', error: (err as Error).message })
      if (!stopped) setQuestion(q) // nothing was answered, so the question goes back in the box
    }
    setLive(null)
  }

  async function clear() {
    if (!window.confirm('Delete this conversation? The next question starts again with only the form.')) return
    try {
      await startOver(formId)
      setMessages([])
      setFailed(null)
    } catch (err) {
      setLoadError((err as Error).message)
    }
  }

  return (
    <div className="card summary chat" aria-live="polite">
      <div className="card-head">
        <h2 className="chat-title">
          {/* The card's badge: a speech bubble with the sparkle the Summarize button uses for AI. */}
          <span className="chat-badge" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24">
              <path fill="#fff" d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H11l-4.2 3.6c-.5.4-1.3.1-1.3-.6V16A2.5 2.5 0 0 1 4 13.5v-8z" />
              <path fill="var(--blue)" d="M12 5.6l1.05 2.85 2.85 1.05-2.85 1.05L12 13.4l-1.05-2.85L8.1 9.5l2.85-1.05z" />
            </svg>
          </span>
          Ask about this patient
        </h2>
        <span className="card-head-side">
          {messages.length > 0 && !live && (
            <button type="button" className="link" onClick={() => setHidden(!hidden)} aria-expanded={!hidden}>
              {hidden ? `Show conversation (${questions} ${questions === 1 ? 'question' : 'questions'})` : 'Hide conversation'}
            </button>
          )}
          <span className="pill ai">AI generated</span>
        </span>
      </div>
      {loadError && <p className="notice error">{loadError}</p>}
      {messages.length === 0 && !live && !failed && (
        <p className="muted">Ask a question about this form. The answers come only from what the form says.</p>
      )}
      <div className="chat-log" hidden={hidden}>
        {messages.map((m) =>
          m.role === 'nurse' ? (
            <p key={m.id} className="chat-msg nurse">{m.text}</p>
          ) : (
            <div key={m.id} className="chat-msg assistant">
              <p>{m.text}</p>
              {m.unchecked && <p className="notice warn">{UNCHECKED}</p>}
              <small>{m.inputTokens} tokens in · {m.outputTokens} tokens out · {m.seconds.toFixed(1)} seconds</small>
            </div>
          ),
        )}
        {live && (
          <>
            <p className="chat-msg nurse">{live.question}</p>
            <div className="chat-msg assistant">
              {live.text ? <p>{live.text}</p> : <p className="muted waiting"><span className="spinner" aria-hidden="true" />Reading the form...</p>}
            </div>
          </>
        )}
        {failed && (
          <>
            <p className="chat-msg nurse">{failed.question}</p>
            <div className="chat-msg assistant">
              {failed.text && <p>{failed.text}</p>}
              <p className="notice error">{failed.error}</p>
            </div>
          </>
        )}
      </div>
      <form className="chat-ask" onSubmit={ask}>
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about this form"
          maxLength={500}
          disabled={live !== null}
          aria-label="Question about this form"
        />
        <button className="primary" disabled={noKey || live !== null || question.trim() === ''} title={noKey ? 'Add a Gemini key in Settings first' : undefined}>
          Ask
        </button>
        {messages.length > 0 && (
          <button type="button" className="secondary" onClick={clear} disabled={live !== null}>
            Start over
          </button>
        )}
      </form>
    </div>
  )
}
