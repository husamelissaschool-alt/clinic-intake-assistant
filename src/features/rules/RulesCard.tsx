// NEW IN WEEK 6. This file did not exist before.
//
// The card for Check against clinic rules: the alerts, each naming the rule it rests on and the
// words of the form and of the rule it quotes. Two rules shape it. Everything from the model is
// marked AI generated. An alert that failed a check is shown marked, beside the sound ones, never
// hidden and never dressed up. How retrieval found each rule (its similarity to the form and the
// lines of the form that found it) shows only when Show retrieval details is on: off for the
// nurse, on in class. `npm run try-retrieval` prints the whole table.
import { useState } from 'react'
import type { Alert, RulesResult, SentRule } from './rules'

/** A caution triangle: the alert itself, the part the nurse should look at first. */
function CautionIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M10.3 3.6 1.9 18a2 2 0 0 0 1.7 3h16.8a2 2 0 0 0 1.7-3L13.7 3.6a2 2 0 0 0-3.4 0z" fill="#f5a524" />
      <path d="M12 9v5" stroke="#3d2600" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="12" cy="17.3" r="1.3" fill="#3d2600" />
    </svg>
  )
}

/** An open book: the clinic's rule. Drawn inline like the app's other icons. */
function BookIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 4h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2z" />
      <path d="M22 4h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7z" />
    </svg>
  )
}

/** A clipboard: the patient's intake form. */
function ClipboardIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="5" y="4" width="14" height="18" rx="2" />
      <path d="M9 2h6v4H9zM9 11h6M9 15h6" />
    </svg>
  )
}

type Props = {
  result?: RulesResult // the last answer for this visit, if there is one
  error?: string // the last failure for this visit, if there is one
  busy: boolean // true while a request for this visit is in flight
  /** Week 6: true inside the tabbed panel, where the tab is the heading and the panel is the card. */
  inTab?: boolean
  /** Week 6: opens the Clinic rules tab at one rule. Given, each alert's rule name is a link to it. */
  onOpenRule?: OpenRule
  /** Week 6: show each rule's similarity and the form lines that found it. Off by default. */
  showRetrieval?: boolean
}

/** Opens the Clinic rules tab at one rule, named by its document and section. */
export type OpenRule = (document: string, section: string) => void

export function RulesCard({ result, error, busy, inTab, onOpenRule, showRetrieval }: Props) {
  if (!result && !error && !busy) return null
  // Only an answer the model wrote is AI generated. "Nothing to check" is written by our code, with no call.
  const generated = result?.outcome === 'checked' && !busy
  return (
    <div className={inTab ? 'summary in-tab' : 'card summary rules'} aria-live="polite">
      {/* ── Week 6: the pill only above a real answer. An error, the wait, or the "nothing to check"
          message (no call made) is not AI generated. ── */}
      {(!inTab || generated) && (
        <div className={inTab ? 'card-head end' : 'card-head'}>
          {!inTab && <h2>Safety check</h2>}
          {generated && <span className="pill ai">AI generated</span>}
        </div>
      )}
      {busy && <p className="muted waiting"><span className="spinner" aria-hidden="true" />Searching the clinic's rules, then asking the model which ones apply to this form.</p>}
      {error && !busy && <p className="notice error">{error}</p>}
      {result && !busy && <Outcome result={result} onOpenRule={onOpenRule} showRetrieval={showRetrieval} />}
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

/** The two outcomes, told apart in words: nothing to search, and the checked alerts. */
function Outcome({ result, onOpenRule, showRetrieval }: { result: RulesResult; onOpenRule?: OpenRule; showRetrieval?: boolean }) {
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
          {result.alerts.map((alert, i) => <AlertItem key={i} alert={alert} rule={result.rules.find((r) => sameSource(r, alert))} onOpenRule={onOpenRule} showRetrieval={showRetrieval} />)}
        </ul>
      )}
    </div>
  )
}

const fold = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')
const sameSource = (a: { document: string; section: string }, b: { source: { document: string; section: string } }) =>
  fold(a.document) === fold(b.source.document) && fold(a.section) === fold(b.source.section)

/**
 * One alert, in three labelled parts so they read apart: what the assistant flagged (the model's
 * sentence), the clinic rule it rests on (where retrieval found it, and the rule's own words), and
 * the words on the form it is based on. Then the mark, when a check failed.
 */
function AlertItem({ alert, rule, onOpenRule, showRetrieval }: { alert: Alert; rule?: SentRule; onOpenRule?: OpenRule; showRetrieval?: boolean }) {
  return (
    <li className={alert.checked ? 'rule-alert' : 'rule-alert unchecked'}>
      {/* Three parts, each with its own colour and icon: blue with a caution sign (what to look at),
          green with a book (the clinic's rule), grey with a clipboard (the form). */}
      <section className="alert-part alert-finding">
        <h4 className="alert-label"><CautionIcon />What the assistant flagged</h4>
        <p>{alert.rule}</p>
      </section>
      <section className="alert-part alert-rule">
        <h4 className="alert-label"><BookIcon />Clinic rule</h4>
        <SourceLink alert={alert} rule={rule} onOpenRule={onOpenRule} showRetrieval={showRetrieval} />
        <blockquote className="alert-quote"><q>{alert.from_the_rule}</q></blockquote>
      </section>
      <section className="alert-part alert-form">
        <h4 className="alert-label"><ClipboardIcon />From the form</h4>
        <ul className="alert-form-quotes">
          {alert.from_the_form.map((passage, j) => <li key={j}><q>{passage}</q></li>)}
        </ul>
      </section>
      {!alert.checked && <p className="notice warn">{alert.reason}</p>}
    </li>
  )
}

/**
 * Where the rule came from: the document, then the section. In the tabbed page the section name
 * opens the Clinic rules tab at that rule; on its own, a click shows the rule's full text here.
 * With Show retrieval details on, a line under it says how retrieval found the rule.
 */
function SourceLink({ alert, rule, onOpenRule, showRetrieval }: { alert: Alert; rule?: SentRule; onOpenRule?: OpenRule; showRetrieval?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <p className="alert-source">
        {alert.source.document} ·{' '}
        {onOpenRule ? (
          <button type="button" className="link" title="Open this rule in the Clinic rules tab" onClick={() => onOpenRule(alert.source.document, alert.source.section)}>
            {alert.source.section} <span aria-hidden="true">→</span>
          </button>
        ) : rule ? (
          <button type="button" className="link" onClick={() => setOpen((o) => !o)} aria-expanded={open}>{alert.source.section}</button>
        ) : (
          <em>{alert.source.section}</em>
        )}
      </p>
      {showRetrieval && rule && (
        <p className="alert-meta">
          <span className="alert-chip" title="How close this rule's text was to the form, from 0 to 1">similarity {rule.score.toFixed(2)}</span>
          {rule.foundBy.length > 0 && <span>found by {rule.foundBy.join(', ')}</span>}
        </p>
      )}
      {open && rule && <blockquote className="rule-text">{rule.text}</blockquote>}
    </>
  )
}
