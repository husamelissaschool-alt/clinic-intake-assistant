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
          {/* The card's badge: a small assistant robot with a headset and a medical cross. */}
          <span className="chat-badge" aria-hidden="true">
            <svg width="34" height="34" viewBox="0 0 40 40">
              {/* antennae */}
              <path d="M15 10.5L13.5 5.5M25 10.5L26.5 5.5" stroke="#8fa6d6" strokeWidth="1.4" strokeLinecap="round" />
              <circle cx="13.3" cy="4.8" r="1.5" fill="var(--blue)" />
              <circle cx="26.7" cy="4.8" r="1.5" fill="var(--blue)" />
              {/* headset band and ear cups */}
              <path d="M7.5 20a12.5 12.5 0 0 1 25 0" stroke="#8fa6d6" strokeWidth="1.4" fill="none" />
              <rect x="5.5" y="16.5" width="4.5" height="8" rx="2.2" fill="#c9d8fb" stroke="#8fa6d6" strokeWidth="0.8" />
              <rect x="30" y="16.5" width="4.5" height="8" rx="2.2" fill="#c9d8fb" stroke="#8fa6d6" strokeWidth="0.8" />
              {/* head, visor and eyes */}
              <rect x="9" y="10" width="22" height="17" rx="8" fill="#fff" stroke="#c3cfe6" strokeWidth="0.8" />
              <rect x="12" y="13.8" width="16" height="8.6" rx="4.3" fill="#18213d" />
              <circle cx="16.4" cy="18.1" r="2.3" fill="#4d8bff" />
              <circle cx="23.6" cy="18.1" r="2.3" fill="#4d8bff" />
              <circle cx="17.1" cy="17.4" r="0.7" fill="#fff" />
              <circle cx="24.3" cy="17.4" r="0.7" fill="#fff" />
              {/* body with a medical cross */}
              <rect x="14" y="28.3" width="12" height="10" rx="4.5" fill="#fff" stroke="#c3cfe6" strokeWidth="0.8" />
              <path d="M19.1 30.6h1.8v1.9h1.9v1.8h-1.9v1.9h-1.8v-1.9h-1.9v-1.8h1.9z" fill="var(--blue)" />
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
