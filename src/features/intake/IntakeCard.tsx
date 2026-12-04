// NEW IN WEEK 4. This file did not exist before.
//
// The card for Structured intake: the form read into named fields, and the urgency flag with its
// reason. Three rules shape it. Everything from the model is marked AI generated. A field the form
// did not fill in says "not stated on the form", never "none". And the flag is a suggestion: the
// nurse confirms it or sets it aside, and nothing on the page is reordered by the model.
import type { Flag, IntakeFields, IntakeResult } from './intake'

/** What the nurse did with the flag. Kept by the page for this visit only; nothing is stored. */
export type FlagDecision = 'open' | 'confirmed' | 'aside'

type Props = {
  result?: IntakeResult // the last answer for this patient, if there is one
  error?: string // the last failure for this patient, if there is one
  busy: boolean // true while a request for this patient is in flight
  decision: FlagDecision
  onDecide: (decision: FlagDecision) => void
}

/** The three steps of the staircase that answer in prose, named as the lecture names them. */
const VERSION_NAMES: Record<number, string> = { 1: 'zero-shot', 2: 'few-shot', 3: 'reasoning', 4: 'structured output' }

export function IntakeCard({ result, error, busy, decision, onDecide }: Props) {
  if (!result && !error && !busy) return null
  return (
    <div className="card summary intake" aria-live="polite">
      <div className="card-head">
        <h2>Structured intake</h2>
        <span className="pill ai">AI generated</span>
      </div>
      {busy && <p className="muted">Reading the form into named fields. If the model is busy, the server waits and tries again.</p>}
      {error && !busy && <p className="notice error">{error}</p>}
      {result && !busy && result.kind === 'text' && (
        <>
          {/* Versions 1 to 3 answer in prose. A person can read it; code cannot check it, so there is no flag. */}
          <p className="summary-text">{result.text}</p>
          <p className="muted">
            Prompt version {result.version}, {VERSION_NAMES[result.version]}: text for a person to read. Code cannot check prose, so there is no flag.
          </p>
        </>
      )}
      {result && !busy && result.kind === 'structured' && (
        <>
          {result.flag && <FlagBlock flag={result.flag} decision={decision} onDecide={onDecide} />}
          {result.unchecked && <p className="notice warn">{result.unchecked}</p>}
          <Fields fields={result.intake} />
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

/** The flag, in the color of its label, with the reason and the nurse's two buttons. */
function FlagBlock({ flag, decision, onDecide }: { flag: Flag; decision: FlagDecision; onDecide: (d: FlagDecision) => void }) {
  if (decision === 'aside') {
    return (
      <p className="muted flag-aside">
        Flag set aside by the nurse. <button type="button" className="link" onClick={() => onDecide('open')}>Show it again</button>
      </p>
    )
  }
  return (
    <div className={`flag ${flag.urgency}`}>
      <div className="flag-head">
        <span className="pill flag-pill">{flag.urgency}</span>
        <strong>{decision === 'confirmed' ? 'Confirmed by the nurse' : 'Read this form first? AI suggestion. The nurse decides.'}</strong>
      </div>
      <p>{flag.reason}</p>
      {decision === 'open' && (
        <div className="actions">
          <button type="button" className="secondary" onClick={() => onDecide('confirmed')}>Confirm</button>
          <button type="button" className="secondary" onClick={() => onDecide('aside')}>Set aside</button>
        </div>
      )}
    </div>
  )
}

/** The four fields. null is shown as "not stated on the form"; an empty list as what the form said. */
function Fields({ fields }: { fields: IntakeFields }) {
  const notStated = <span className="muted">not stated on the form</span>
  return (
    <dl className="summary-lines">
      <div className="summary-line">
        <dt>Reason for visit</dt>
        <dd>{fields.reason_for_visit ?? notStated}</dd>
      </div>
      <div className="summary-line">
        <dt>Symptoms</dt>
        <dd>{fields.symptoms === null ? notStated : fields.symptoms.length === 0 ? 'none checked' : fields.symptoms.join('; ')}</dd>
      </div>
      <div className="summary-line flagged">
        <dt>Medications</dt>
        <dd>
          {fields.medications === null ? notStated : fields.medications.length === 0 ? 'none' : (
            <ul>{fields.medications.map((m, i) => <li key={i}>{[m.name, m.dose, m.note].filter(Boolean).join(' · ')}</li>)}</ul>
          )}
        </dd>
      </div>
      <div className="summary-line flagged">
        <dt>Allergies</dt>
        <dd>
          {fields.allergies === null ? notStated : fields.allergies.length === 0 ? 'none, as stated on the form' : (
            <ul>{fields.allergies.map((a, i) => <li key={i}>{[a.name, a.reaction].filter(Boolean).join(' · ')}</li>)}</ul>
          )}
        </dd>
      </div>
    </dl>
  )
}
