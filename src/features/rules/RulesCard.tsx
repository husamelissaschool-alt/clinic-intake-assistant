// NEW IN WEEK 6. This file did not exist before.
//
// The card for Check against clinic rules: the alerts, each naming the rule it rests on and the
// words of the form and of the rule it quotes, and under them the detail of how the rules were
// found. Three rules shape it. Everything from the model is marked AI generated. An alert that
// failed a check is shown marked, beside the sound ones, never hidden and never dressed up. And the
// search is shown in numbers, so a student can see what retrieval did before the model saw anything.
import { useState } from 'react'
import { loadPassage, type Alert, type PassageText, type RulesResult, type SentRule } from './rules'

type Props = {
  result?: RulesResult // the last answer for this visit, if there is one
  error?: string // the last failure for this visit, if there is one
  busy: boolean // true while a request for this visit is in flight
}

export function RulesCard({ result, error, busy }: Props) {
  if (!result && !error && !busy) return null
  return (
    <div className="card summary rules" aria-live="polite">
      <div className="card-head">
        <h2>Clinic rules</h2>
        <span className="pill ai">AI generated</span>
      </div>
      {busy && <p className="muted waiting"><span className="spinner" aria-hidden="true" />Searching the clinic documents, then asking the model which rules apply.</p>}
      {error && !busy && <p className="notice error">{error}</p>}
      {result && !busy && <Outcome result={result} />}
      {result && !busy && result.outcome !== 'nothing_to_check' && <SearchDetail result={result} />}
      {result && !busy && result.usage && (
        <small>
          {result.usage.inputTokens} tokens in · {result.usage.outputTokens} tokens out
          {result.usage.thoughtTokens ? ` (${result.usage.thoughtTokens} thinking)` : ''} · {result.usage.totalTokens} billed in total · {(result.seconds ?? 0).toFixed(1)} seconds
          {(result.attempts ?? 1) > 1 && ` · ${result.attempts} attempts`}
          {result.finding && ` · finding the rules: ${result.finding.inputTokens} tokens in, ${result.finding.seconds.toFixed(1)} seconds`}
        </small>
      )}
    </div>
  )
}

/** The three outcomes, told apart in words: nothing to search, nothing close, and the checked alerts. */
function Outcome({ result }: { result: RulesResult }) {
  if (result.outcome !== 'checked') return <p className="muted">{result.message}</p>
  return (
    <div className="rules-alerts">
      {result.note && <p className="notice warn">{result.note}</p>}
      {result.alerts.length === 0 ? (
        <p className="rules-none">
          <strong>No alerts.</strong> {result.rules.length} {result.rules.length === 1 ? 'rule was' : 'rules were'} compared with this form and none applies.
        </p>
      ) : (
        <ul>
          {result.alerts.map((alert, i) => <AlertItem key={i} alert={alert} rule={result.rules.find((r) => sameSource(r, alert))} />)}
        </ul>
      )}
    </div>
  )
}

const fold = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')
const sameSource = (a: { document: string; section: string }, b: { source: { document: string; section: string } }) =>
  fold(a.document) === fold(b.source.document) && fold(a.section) === fold(b.source.section)

/** One alert: the sentence, the source, the two quotes, and the mark when a check failed. */
function AlertItem({ alert, rule }: { alert: Alert; rule?: SentRule }) {
  return (
    <li className={alert.checked ? 'rule-alert' : 'rule-alert unchecked'}>
      <p>{alert.rule}</p>
      <small className="rule-source">
        Source: {alert.source.document}, <SourceLink alert={alert} rule={rule} />
      </small>
      <small>
        From the form: {alert.from_the_form.map((passage, j) => (
          <span key={j}>{j > 0 && ' · '}<q>{passage}</q></span>
        ))}
      </small>
      <small>From the rule: <q>{alert.from_the_rule}</q></small>
      {!alert.checked && <p className="notice warn">{alert.reason}</p>}
    </li>
  )
}

/** The section name, and when the rule was sent, a link that opens its full text. */
function SourceLink({ alert, rule }: { alert: Alert; rule?: SentRule }) {
  const [passage, setPassage] = useState<PassageText | null>(null)
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState('')
  if (!rule) return <em>{alert.source.section}</em>
  async function toggle() {
    if (!open && !passage) {
      try {
        setPassage(await loadPassage(rule!.passageId))
      } catch (e) {
        setFailed((e as Error).message)
      }
    }
    setOpen((o) => !o)
  }
  return (
    <>
      <button type="button" className="link" onClick={toggle}>{alert.source.section}</button>
      {open && failed && <span className="notice error">{failed}</span>}
      {open && passage && <blockquote className="rule-text">{passage.text}</blockquote>}
    </>
  )
}

/** How the rules were found: the lines searched, and every passage with its best score, sent or not. */
function SearchDetail({ result }: { result: RulesResult }) {
  const [open, setOpen] = useState(false)
  const { search, rules } = result
  return (
    <div className="rules-search">
      <button type="button" className="link" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        {open ? 'Hide' : 'Show'} how the rules were found
      </button>
      {open && (
        <>
          <p className="muted">
            Each line of the form became one query, embedded and compared with every passage of the clinic documents
            by cosine similarity. The closest passages for each line were sent to the model as rules; {rules.length} in all.
          </p>
          <h3>Searched for</h3>
          <ul className="rules-queries">
            {search.queries.map((q, i) => <li key={i}><strong>{q.label}</strong> <q>{q.text}</q></li>)}
          </ul>
          <h3>Passages compared, closest first</h3>
          <div className="usage-scroll">
            <table className="usage-table">
              <thead>
                <tr><th>Document</th><th>Section</th><th className="num">Similarity</th><th>Found by</th><th>Sent</th></tr>
              </thead>
              <tbody>
                {search.compared.map((c) => {
                  const sent = rules.find((r) => r.passageId === c.passageId)
                  return (
                    <tr key={c.passageId} className={c.sent ? 'sent' : undefined}>
                      <td>{c.document}</td>
                      <td>{c.section}</td>
                      <td className="num">{c.score.toFixed(3)}</td>
                      <td>{sent ? sent.foundBy.join(', ') : ''}</td>
                      <td>{c.sent ? 'Yes' : ''}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
