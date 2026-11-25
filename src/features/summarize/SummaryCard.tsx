import type { Summary } from './summarize'

type Props = { summary?: Summary; error?: string; busy: boolean }

/** Shows the assistant's summary, clearly marked as AI generated and kept apart from the form. */
export function SummaryCard({ summary, error, busy }: Props) {
  if (!summary && !error && !busy) return null
  return (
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
          <small>
            {summary.usage.inputTokens} tokens in · {summary.usage.outputTokens} tokens out · {summary.usage.totalTokens} billed in total · {summary.seconds.toFixed(1)} seconds
          </small>
        </>
      )}
    </div>
  )
}
