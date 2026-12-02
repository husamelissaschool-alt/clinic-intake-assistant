// NEW IN WEEK 3. This file did not exist in the baseline.
//
// The AI usage panel: today's model calls as a table, with the totals above it. It opens over the
// page like Settings does and loads fresh records each time it opens. The table answers four
// questions without a special tool: how many calls today, what they cost in tokens, how many
// failed, and how many needed a retry.
import { useEffect, useState } from 'react'
import { loadUsage, type Usage } from './usage'

type Props = { onClose: () => void }

/** The clock time of a record, in this computer's time zone. */
function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

export function UsagePanel({ onClose }: Props) {
  const [usage, setUsage] = useState<Usage | null>(null)
  const [error, setError] = useState('')

  /** Asks the server for today's records. Runs when the panel opens and when Refresh is clicked. */
  function refresh() {
    setError('')
    loadUsage().then(setUsage).catch((e: Error) => setError(e.message))
  }
  useEffect(refresh, [])

  const t = usage?.totals
  return (
    <div className="settings-backdrop" onClick={onClose}>
      {/* Clicks inside the panel must not close it, so they stop here. */}
      <section className="card settings usage" onClick={(e) => e.stopPropagation()} aria-label="AI usage">
        <div className="card-head">
          <h2>AI usage today</h2>
          <span className="usage-actions">
            <button type="button" className="link dark" onClick={refresh}>Refresh</button>
            <button type="button" className="link dark" onClick={onClose}>Close</button>
          </span>
        </div>
        <p className="muted">
          One row per call to the model, newest first. Numbers and labels only: the text that was sent and the
          answer that came back are never recorded.
        </p>
        {error && <p className="notice error">{error}</p>}
        {t && (
          <p className="notice usage-totals">
            Today: {t.calls} {t.calls === 1 ? 'call' : 'calls'} · {t.inputTokens} tokens in · {t.outputTokens} out · {t.failed} failed · {t.retried} retried
          </p>
        )}
        {usage && usage.calls.length === 0 && <p className="muted">No calls yet today. Click Summarize intake or Test connection, then come back.</p>}
        {usage && usage.calls.length > 0 && (
          <div className="usage-scroll">
            <table className="usage-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Feature</th>
                  <th>Model</th>
                  <th className="num">Tokens in</th>
                  <th className="num">Tokens out</th>
                  <th className="num">Seconds</th>
                  <th className="num">Attempts</th>
                  <th>Outcome</th>
                </tr>
              </thead>
              <tbody>
                {usage.calls.map((row, i) => (
                  <tr key={`${row.at}-${i}`} className={row.outcome === 'success' ? undefined : 'failed'}>
                    <td>{clock(row.at)}</td>
                    <td>{row.feature}</td>
                    <td>{row.model}</td>
                    <td className="num">{row.inputTokens}</td>
                    <td className="num">{row.outputTokens}</td>
                    <td className="num">{row.seconds.toFixed(1)}</td>
                    <td className="num">{row.attempts}</td>
                    <td>{row.label}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
