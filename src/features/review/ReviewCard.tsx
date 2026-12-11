// NEW IN WEEK 4. This file did not exist before.
//
// The card for Intake review: the label with its reason, and the flags with the words of the form
// they rest on. Three rules shape it. Everything from the model is marked AI generated. The two
// empty answers look different: "nothing on the form to flag" is not "not enough on the form to
// review". And the label is a suggestion: the nurse confirms it or sets it aside, and nothing on
// the page is reordered by the model.
import type { Flag, Label, ReviewResult } from './review'

/** What the nurse did with the label. Kept by the page for this visit only; nothing is stored. */
export type LabelDecision = 'open' | 'confirmed' | 'aside'

type Props = {
  result?: ReviewResult // the last answer for this visit, if there is one
  error?: string // the last failure for this visit, if there is one
  busy: boolean // true while a request for this visit is in flight
  decision: LabelDecision
  onDecide: (decision: LabelDecision) => void
  /** Week 6: true inside the tabbed panel, where the tab is the heading and the panel is the card. */
  inTab?: boolean
}

/** The four steps of the staircase, named as the lecture names them. */
const VERSION_NAMES: Record<number, string> = { 1: 'zero-shot', 2: 'few-shot', 3: 'reasoning', 4: 'structured output' }

export function ReviewCard({ result, error, busy, decision, onDecide, inTab }: Props) {
  if (!result && !error && !busy) return null
  return (
    <div className={inTab ? 'summary in-tab' : 'card summary review'} aria-live="polite">
      {/* ── Week 6: the pill only above a real answer. An error or the wait is not AI generated. ── */}
      {(!inTab || (result && !busy)) && (
        <div className={inTab ? 'card-head end' : 'card-head'}>
          {!inTab && <h2>Intake review</h2>}
          {result && !busy && <span className="pill ai">AI generated</span>}
        </div>
      )}
      {/* While the model answers: a turning circle and one sentence. A review takes a few seconds, most of them thinking. */}
      {busy && <p className="muted waiting"><span className="spinner" aria-hidden="true" />Reviewing the form. If the model is busy, the server waits and tries again.</p>}
      {error && !busy && <p className="notice error">{error}</p>}
      {result && !busy && result.kind === 'text' && (
        <>
          {/* Versions 1 to 3 answer in prose. A person can read it; code cannot check it, so there is no label box. */}
          <p className="summary-text">{result.text}</p>
          <p className="muted">
            Prompt version {result.version}, {VERSION_NAMES[result.version]}: text for a person to read. Code cannot check prose, so there is no label.
          </p>
        </>
      )}
      {result && !busy && result.kind === 'structured' && (
        <>
          {result.label && <LabelBlock label={result.label} decision={decision} onDecide={onDecide} />}
          {result.unchecked && <p className="notice warn">{result.unchecked}</p>}
          <Flags flags={result.flags} />
        </>
      )}
      {result && !busy && (
        <small>
          {result.usage.inputTokens} tokens in · {result.usage.outputTokens} tokens out
          {result.usage.thoughtTokens ? ` (${result.usage.thoughtTokens} thinking)` : ''} · {result.usage.totalTokens} billed in total · {result.seconds.toFixed(1)} seconds
          {result.attempts > 1 && ` · ${result.attempts} attempts`}
        </small>
      )}
    </div>
  )
}

/** The label, in the color of its word, with the reason and the nurse's two buttons. */
function LabelBlock({ label, decision, onDecide }: { label: Label; decision: LabelDecision; onDecide: (d: LabelDecision) => void }) {
  if (decision === 'aside') {
    return (
      <p className="muted flag-aside">
        Label set aside by the nurse. <button type="button" className="link" onClick={() => onDecide('open')}>Show it again</button>
      </p>
    )
  }
  return (
    <div className={`flag ${label.urgency}`}>
      <div className="flag-head">
        <span className="pill flag-pill">{label.urgency}</span>
        <strong>{decision === 'confirmed' ? 'Confirmed by the nurse' : 'Read this form first? AI suggestion. The nurse decides.'}</strong>
      </div>
      <p>{label.reason}</p>
      {decision === 'open' && (
        <div className="actions">
          <button type="button" className="secondary" onClick={() => onDecide('confirmed')}>Confirm</button>
          <button type="button" className="secondary" onClick={() => onDecide('aside')}>Set aside</button>
        </div>
      )}
    </div>
  )
}

/** The flags, each with the passages of the form it rests on. The two empty answers are told apart. */
function Flags({ flags }: { flags: Flag[] | null }) {
  return (
    <div className="review-flags">
      <h3>Flags</h3>
      {flags === null ? (
        <p className="muted">Not enough on the form to review. Ask the patient.</p>
      ) : flags.length === 0 ? (
        <p className="muted">Nothing on the form to flag.</p>
      ) : (
        <ul>
          {flags.map((flag, i) => (
            <li key={i}>
              <p>{flag.finding}</p>
              <small>
                From the form: {flag.from_the_form.map((passage, j) => (
                  <span key={j}>{j > 0 && ' · '}<q>{passage}</q></span>
                ))}
              </small>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
