// NEW IN WEEK 2. This file did not exist in the baseline.
//
// The card that shows the assistant's answer. Two rules shape it: the AI text is labeled, and it
// is kept apart from the patient's own words in the form below. The styles it uses (.summary and
// .pill.ai) were already in styles.css.
import type { Summary } from './summarize'

type Props = {
  summary?: Summary // the last answer for this visit, if there is one
  error?: string // the last failure for this visit, if there is one
  busy: boolean // true while a request for this visit is in flight
  /** Week 6: true inside the tabbed panel, where the tab is the heading and the panel is the card. */
  inTab?: boolean
}

/**
 * The server's instruction asks for exactly four lines with fixed jobs. When the answer has four
 * lines, the card labels them so the nurse can find each one at a glance. Any other shape is
 * shown as plain text: the card never rearranges what the model said.
 */
const LINE_LABELS = ['Why they are here', 'Medications and allergies', 'History that matters', 'Before you call them in']

/** Shows the assistant's summary, clearly marked as AI generated and kept apart from the form. */
export function SummaryCard({ summary, error, busy, inTab }: Props) {
  // Nothing to show yet: the nurse has not clicked Summarize for this visit.
  if (!summary && !error && !busy) return null
  const lines = summary ? summary.text.split('\n').map((line) => line.trim()).filter(Boolean) : []
  return (
    // aria-live asks screen readers to announce the text when it changes.
    <div className={inTab ? 'summary in-tab' : 'card summary'} aria-live="polite">
      {/* ── Week 6: the pill only above a real answer. An error or the wait is not AI generated. ── */}
      {(!inTab || (summary && !busy)) && (
        <div className={inTab ? 'card-head end' : 'card-head'}>
          {!inTab && <h2>Assistant summary</h2>}
          {summary && !busy && <span className="pill ai">AI generated</span>}
        </div>
      )}
      {/* ── Week 3: the page cannot see a retry happen, so the waiting text says what the server may be doing. */}
      {/* ── Week 4: a turning circle in front of the sentence, so the wait is visible at a glance. */}
      {busy && <p className="muted waiting"><span className="spinner" aria-hidden="true" />Reading the form. If the model is busy, the server waits and tries again.</p>}
      {/* ── end Week 4 */}
      {/* ── end Week 3 */}
      {error && !busy && <p className="notice error">{error}</p>}
      {summary && !busy && (
        <>
          {lines.length === LINE_LABELS.length ? (
            <dl className="summary-lines">
              {lines.map((line, i) => (
                <div key={i} className={i === 1 ? 'summary-line flagged' : 'summary-line'}>
                  <dt>{LINE_LABELS[i]}</dt>
                  <dd>{line}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="summary-text">{summary.text}</p>
          )}
          {/* The cost line. Every call has a price and a delay, and the nurse can see both.
              Week 3: the seconds now come from the server, and a retry shows up as "2 attempts". */}
          <small>
            {summary.usage.inputTokens} tokens in · {summary.usage.outputTokens} tokens out · {summary.usage.totalTokens} billed in total · {summary.seconds.toFixed(1)} seconds
            {/* ── Week 3 */}
            {summary.attempts > 1 && ` · ${summary.attempts} attempts`}
            {/* ── end Week 3 */}
          </small>
        </>
      )}
    </div>
  )
}
