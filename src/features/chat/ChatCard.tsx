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
//   - The conversation has a height limit, about two exchanges, and scrolls inside it, always to
//     the newest answer. The grip under it drags the limit taller or shorter; the page remembers it.
//
// Week 7: when the model asked for the patient's past visits, a line under the answer says how many
// our code looked up, so the nurse knows that the answer rests on more than the form on screen.
//
// App.tsx gives each visit its own card (key={visit.id}), so switching visits shows that visit's
// conversation and nothing carries over.
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { AssistantIcon } from './AssistantIcon'
import { askQuestion, AskError, loadChat, startOver, type ChatMessage } from './chat'

type Props = {
  formId: number
  /** True when no Gemini key is saved: the box stays, the Ask button is off. */
  noKey: boolean
  // ── Week 6 ───────────────────────────────────────────────────────────────────────────────────
  /** True inside the tabbed panel, where the tab is the heading and the panel is the card. */
  inTab?: boolean
  // ── end Week 6 ───────────────────────────────────────────────────────────────────────────────
}

/** The question being answered right now, and what has arrived of its answer. */
type Live = { question: string; text: string; pastVisits: number | null /* Week 7 */ }
/** A question whose answer failed: what arrived of it, if anything, and the message. Not saved. */
type Failed = { question: string; text: string; error: string }

const UNCHECKED = 'This answer quotes words that are not on the form. Check the form.'
// ── Week 7 ────────────────────────────────────────────────────────────────────────────────────
const UNCHECKED_PAST = 'This answer quotes words that are not on the form or in the past visits. Check them.'
/** The line that says what our code looked up for this answer. Nothing when it looked up nothing. */
function Lookup({ pastVisits }: { pastVisits: number | null }) {
  if (pastVisits === null) return null
  if (pastVisits === 0) return <p className="chat-lookup">Looked for past visits. There are none.</p>
  return <p className="chat-lookup">Looked up {pastVisits} past {pastVisits === 1 ? 'visit' : 'visits'}.</p>
}
// ── end Week 7 ────────────────────────────────────────────────────────────────────────────────

/** How tall the conversation may grow before it scrolls, in pixels. About two exchanges at first. */
const LOG_HEIGHT = { start: 300, min: 160, max: 900, step: 40 }
const HEIGHT_KEY = 'chat-log-height' // kept in the browser, so the size the nurse picks stays
const clampHeight = (h: number) => Math.min(LOG_HEIGHT.max, Math.max(LOG_HEIGHT.min, Math.round(h)))
function savedHeight(): number {
  const saved = Number(localStorage.getItem(HEIGHT_KEY))
  return saved ? clampHeight(saved) : LOG_HEIGHT.start
}

export function ChatCard({ formId, noKey, inTab }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [loadError, setLoadError] = useState('')
  const [question, setQuestion] = useState('')
  const [live, setLive] = useState<Live | null>(null)
  const [failed, setFailed] = useState<Failed | null>(null)
  const [hidden, setHidden] = useState(false)
  const [confirming, setConfirming] = useState(false) // Start over asks first, inside the card
  const [logHeight, setLogHeight] = useState(savedHeight)
  const logRef = useRef<HTMLDivElement>(null)
  // ── Week 6: inside its tab, the question box takes the cursor when the tab opens.
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (inTab) inputRef.current?.focus()
  }, [inTab])
  // ── end Week 6
  const questions = messages.filter((m) => m.role === 'nurse').length

  // Keep the newest words in view: scroll the conversation to its end whenever something is added.
  useEffect(() => {
    const log = logRef.current
    if (log) log.scrollTop = log.scrollHeight
  }, [messages, live, failed, hidden, logHeight])

  // Remember the size the nurse picked, for every visit and after a refresh.
  useEffect(() => {
    localStorage.setItem(HEIGHT_KEY, String(logHeight))
  }, [logHeight])

  /**
   * Dragging the grip: the grip holds on to the pointer (setPointerCapture), so the height follows
   * it even when it moves fast or leaves the grip, and nothing on the page is selected meanwhile.
   */
  const drag = useRef<{ y: number; height: number } | null>(null)
  function startResize(e: ReactPointerEvent<HTMLDivElement>) {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { y: e.clientY, height: logRef.current?.offsetHeight ?? logHeight }
    document.body.classList.add('resizing')
  }
  function moveResize(e: ReactPointerEvent<HTMLDivElement>) {
    if (drag.current) setLogHeight(clampHeight(drag.current.height + e.clientY - drag.current.y))
  }
  function stopResize() {
    drag.current = null
    document.body.classList.remove('resizing')
  }

  /** The grip works from the keyboard too: up and down arrows, and Home for the starting size. */
  function resizeByKey(e: KeyboardEvent<HTMLDivElement>) {
    const change = { ArrowUp: -LOG_HEIGHT.step, ArrowDown: LOG_HEIGHT.step }[e.key as 'ArrowUp' | 'ArrowDown']
    if (change) setLogHeight((h) => clampHeight(h + change))
    else if (e.key === 'Home') setLogHeight(LOG_HEIGHT.start)
    else return
    e.preventDefault()
  }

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
    setLive({ question: q, text: '', pastVisits: null })
    setQuestion('')
    let arrived = ''
    let pastVisits: number | null = null // Week 7
    try {
      await askQuestion(formId, q, (piece) => {
        arrived += piece
        setLive({ question: q, text: arrived, pastVisits })
      }, (count) => {
        // Week 7: the answer starts after the lookup, so anything written before it is let go.
        arrived = ''
        pastVisits = count
        setLive({ question: q, text: '', pastVisits })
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

  /** Runs when the nurse confirms Start over: deletes this visit's conversation on the server. */
  async function clear() {
    setConfirming(false)
    try {
      await startOver(formId)
      setMessages([])
      setFailed(null)
    } catch (err) {
      setLoadError((err as Error).message)
    }
  }

  const answered = messages.some((m) => m.role !== 'nurse') || Boolean(live?.text)
  return (
    <div className={inTab ? 'summary chat in-tab' : 'card summary chat'} aria-live="polite">
      {/* ── Week 6: the pill only once the model has answered something. A question with no answer
          yet, or only an error, is not AI generated. ── */}
      {(!inTab || messages.length > 0 || answered) && (
      <div className={inTab ? 'card-head end' : 'card-head'}>
        {!inTab && <h2 className="chat-title">
          {/* The card's badge: a small assistant robot with a headset and a medical cross. */}
          <span className="chat-badge" aria-hidden="true">
            <AssistantIcon size={34} />
          </span>
          Ask about this patient
        </h2>}
        <span className="card-head-side">
          {messages.length > 0 && !live && (
            <button type="button" className="link" onClick={() => setHidden(!hidden)} aria-expanded={!hidden}>
              {hidden ? `Show conversation (${questions} ${questions === 1 ? 'question' : 'questions'})` : 'Hide conversation'}
            </button>
          )}
          {answered && <span className="pill ai">AI generated</span>}
        </span>
      </div>
      )}
      {loadError && <p className="notice error">{loadError}</p>}
      {messages.length === 0 && !live && !failed && (
        <p className="muted">Ask a question about this form or the patient's past visits. The answers come only from what they say.</p>
      )}
      <div className="chat-log" hidden={hidden} ref={logRef} style={{ maxHeight: logHeight }}>
        {messages.map((m) =>
          m.role === 'nurse' ? (
            <p key={m.id} className="chat-msg nurse">{m.text}</p>
          ) : (
            <Reply key={m.id}>
              <p>{m.text}</p>
              <Lookup pastVisits={m.pastVisits} />{/* Week 7 */}
              {m.unchecked && <p className="notice warn">{m.pastVisits === null ? UNCHECKED : UNCHECKED_PAST}</p>}
              <small>{m.inputTokens} tokens in · {m.outputTokens} tokens out · {m.seconds.toFixed(1)} seconds</small>
            </Reply>
          ),
        )}
        {live && (
          <>
            <p className="chat-msg nurse">{live.question}</p>
            <Reply>
              {live.text ? <p>{live.text}</p> : <p className="muted waiting"><span className="spinner" aria-hidden="true" />{live.pastVisits === null ? 'Reading the form...' : 'Reading the past visits...'}</p>}
              <Lookup pastVisits={live.pastVisits} />{/* Week 7 */}
            </Reply>
          </>
        )}
        {failed && (
          <>
            <p className="chat-msg nurse">{failed.question}</p>
            <Reply>
              {failed.text && <p>{failed.text}</p>}
              <p className="notice error">{failed.error}</p>
            </Reply>
          </>
        )}
      </div>
      {!hidden && (messages.length > 0 || live || failed) && (
        <div
          className="chat-resize"
          role="separator"
          aria-orientation="horizontal"
          aria-label="Drag to make the conversation taller or shorter"
          aria-valuemin={LOG_HEIGHT.min}
          aria-valuemax={LOG_HEIGHT.max}
          aria-valuenow={logHeight}
          tabIndex={0}
          title="Drag to resize. Double-click for the starting size."
          onPointerDown={startResize}
          onPointerMove={moveResize}
          onPointerUp={stopResize}
          onPointerCancel={stopResize}
          onKeyDown={resizeByKey}
          onDoubleClick={() => setLogHeight(LOG_HEIGHT.start)}
        />
      )}
      {/* Start over asks in the card, in place of the question box, not in a browser pop-up. */}
      {confirming ? (
        <div
          className="chat-confirm"
          role="alertdialog"
          aria-labelledby="chat-confirm-text"
          onKeyDown={(e) => e.key === 'Escape' && setConfirming(false)}
        >
          <p id="chat-confirm-text">
            <strong>Delete this conversation?</strong> The next question starts again with only the form.
          </p>
          <div className="chat-confirm-actions">
            <button type="button" className="danger" onClick={clear} autoFocus>
              Delete conversation
            </button>
            <button type="button" className="secondary" onClick={() => setConfirming(false)}>
              Keep it
            </button>
          </div>
        </div>
      ) : (
        <form className="chat-ask" onSubmit={ask}>
          <input
            ref={inputRef}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about this form or the past visits"
            maxLength={500}
            disabled={live !== null}
            aria-label="Question about this form or the past visits"
          />
          <button className="primary" disabled={noKey || live !== null || question.trim() === ''} title={noKey ? 'Add a Gemini key in Settings first' : undefined}>
            Ask
          </button>
          {messages.length > 0 && (
            <button type="button" className="secondary" onClick={() => setConfirming(true)} disabled={live !== null}>
              Start over
            </button>
          )}
        </form>
      )}
    </div>
  )
}

/** One answer: the robot, then the bubble with what the model wrote. */
function Reply({ children }: { children: ReactNode }) {
  return (
    <div className="chat-reply">
      <span className="chat-avatar" aria-hidden="true">
        <AssistantIcon size={26} />
      </span>
      <div className="chat-msg assistant">{children}</div>
    </div>
  )
}
