// NEW IN WEEK 2. This file did not exist in the baseline.
//
// The card that shows the assistant's answer. Three rules shape it: the AI text is labeled, it is
// kept apart from the patient's own words in the form below, and it says what it is not (a
// diagnosis). The styles it uses (.summary and .pill.ai) were already in styles.css.
import type { Summary } from './summarize'

type Props = {
  summary?: Summary // the last answer for this patient, if there is one
  error?: string // the last failure for this patient, if there is one
  busy: boolean // true while a request for this patient is in flight
}

/** Shows the assistant's summary, clearly marked as AI generated and kept apart from the form. */
export function SummaryCard({ summary, error, busy }: Props) {
  // Nothing to show yet: the nurse has not clicked Summarize for this patient.
  if (!summary && !error && !busy) return null
  return (
    // aria-live asks screen readers to announce the text when it changes.
    <div className="card summary" aria-live="polite">
      <div className="card-head">
        <h2>Assistant summary</h2>
        <span className="pill ai">AI generated</span>
      </div>
      {busy && <p className="muted">Reading the form.</p>}
      {error && !busy && <p className="notice error">{error}</p>}
      {summary && !busy && (
        <>
          <p className="summary-text">{summary.text}</p>
          <small>Written from the intake form only. Not a diagnosis. Check it against the form below.</small>
          {/* The cost line. Every call has a price and a delay, and the nurse can see both. */}
          <small>
            {summary.usage.inputTokens} tokens in · {summary.usage.outputTokens} tokens out · {summary.usage.totalTokens} billed in total · {summary.seconds.toFixed(1)} seconds
          </small>
        </>
      )}
    </div>
  )
}
