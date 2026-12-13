// The New patient screen: the same intake form as the read-only card, section by section, with a
// box to type in for every field. The nurse types from the paper form, or from a scan of it shown
// beside this card (see ScanPane), and Save writes the patient and today's form to the database.
//
// Until Week 7 nothing here was filled in by software. Week 7 adds Read the scan: the model reads
// the scan and the form fills in, as a draft. The nurse compares it with the paper, and Save does
// what it always did. Every Week 7 change sits between a "Week 7" and an "end Week 7" marker.
import { forwardRef, useImperativeHandle, useState, type ReactNode } from 'react'
import { Section } from '../../components/IntakeForm'
import { readFileAsBase64, savePatient } from '../../lib/data'
import {
  ALCOHOL_OPTIONS, CONDITIONS, CONTACT_OPTIONS, FAMILY_HISTORY, LANGUAGE_OPTIONS, PREGNANCY_OPTIONS,
  SEVERITY_OPTIONS, SEX_OPTIONS, SIGNED_BY_OPTIONS, SYMPTOM_GROUPS, TOBACCO_OPTIONS, YES_NO_OPTIONS,
} from '../../lib/formLists'
import type { Patient } from '../../lib/types'
import { emptyAllergy, emptyDraft, emptyMedication, emptySurgery, missingRequired, toggle, type Draft } from './newPatient'
// ── Week 7 ──────────────────────────────────────────────────────────────────────────────────────
import { requestReadScan, samePatientPart, toDraft, type ScanResult } from '../readScan/readScan'
// ── end Week 7 ──────────────────────────────────────────────────────────────────────────────────

type Props = {
  /** The scan the nurse picked, if any. The parent shows it beside this card and sends it along on Save. */
  scan: File | null
  onSaved: (patient: Patient, warning?: string) => void
  onCancel: () => void
  // ── Week 7 ───────────────────────────────────────────────────────────────────────────────────
  /** Told when a reading starts and ends, so the parent can turn its scan buttons off meanwhile. */
  onReading: (reading: boolean) => void
  // ── end Week 7 ───────────────────────────────────────────────────────────────────────────────
}

// ── Week 7 ──────────────────────────────────────────────────────────────────────────────────────
/** What the parent may ask of this form. The Read the scan button is beside Upload scan, above the form. */
export type NewPatientFormHandle = { readScan: () => void }

/** The words under a box our code could not fill in, until the nurse fills it in or clears the mark. */
function Mark({ message, onClear }: { message?: string; onClear: () => void }) {
  if (!message) return null
  return <p className="box-mark">{message} <button type="button" className="link" onClick={onClear}>Clear</button></p>
}
// ── end Week 7 ──────────────────────────────────────────────────────────────────────────────────

/** One label and control in the editing form. `hint` is shown under the label. */
function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="field">
      <dt>{label}{hint && <small>{hint}</small>}</dt>
      <dd>{children}</dd>
    </div>
  )
}

/** A grid of checkboxes for one list of labels. */
function Checks({ options, checked, onChange, columns = 2 }: { options: string[]; checked: string[]; onChange: (next: string[]) => void; columns?: number }) {
  return (
    <div className="checks" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <label key={o} className="check">
          <input type="checkbox" checked={checked.includes(o)} onChange={() => onChange(toggle(checked, o))} />
          {o}
        </label>
      ))}
    </div>
  )
}

/** A select with a blank first choice, so an unanswered question stays unanswered. */
function Choice({ value, options, onChange, blank = 'Not answered', marked }: { value: string; options: string[]; onChange: (v: string) => void; blank?: string; marked?: boolean }) {
  return (
    <select value={value} aria-invalid={marked} onChange={(e) => onChange(e.target.value)}>
      <option value="">{blank}</option>
      {options.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  )
}

export const NewPatientForm = forwardRef<NewPatientFormHandle, Props>(function NewPatientForm({ scan, onSaved, onCancel, onReading }, ref) {
  const [d, setDraft] = useState<Draft>(emptyDraft)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [noInsurance, setNoInsurance] = useState(false)

  // ── Week 7 ───────────────────────────────────────────────────────────────────────────────────
  const [reading, setReading] = useState(false) // a reading is under way; the boxes are off meanwhile
  const [asking, setAsking] = useState(false) // the page is asking before it replaces what was typed
  const [readError, setReadError] = useState('')
  const [read, setRead] = useState<(ScanResult & { fileName: string }) | null>(null) // the last reading, for its line above the form
  // The boxes a person has to look at, by field name, each with what to tell the nurse.
  const [marks, setMarks] = useState<Record<string, string>>({})
  const clearMark = (field: string) => setMarks((all) => Object.fromEntries(Object.entries(all).filter(([name]) => name !== field)))
  const markCount = Object.keys(marks).length

  /** The button was pressed. If the nurse has typed something, ask first; otherwise read. */
  function startReading() {
    if (!scan || reading) return
    if (noInsurance || !samePatientPart(d, emptyDraft())) setAsking(true)
    else void readTheScan()
  }
  useImperativeHandle(ref, () => ({ readScan: startReading }))

  /** Sends the scan to the server and fills in the form with what comes back. Saves nothing. */
  async function readTheScan() {
    if (!scan) return
    setAsking(false)
    setReadError('')
    setReading(true)
    onReading(true)
    try {
      const result = await requestReadScan(scan.type, await readFileAsBase64(scan))
      setDraft((x) => toDraft(result.reading, x))
      setNoInsurance(result.reading.no_insurance)
      setMarks(Object.fromEntries(result.marks.map((m) => [m.field, m.message])))
      setRead({ ...result, fileName: scan.name })
      setError('')
    } catch (e) {
      setReadError((e as Error).message) // the form stays as it was
    }
    setReading(false)
    onReading(false)
  }
  // ── end Week 7 ───────────────────────────────────────────────────────────────────────────────

  // Three small helpers so each input below is one line: change a patient field, a form field, or
  // one field inside the patient's address, emergency contact or insurance.
  const p = d.patient
  const f = d.form
  // Week 7: filling in a marked box clears its mark.
  const setP = <K extends keyof Draft['patient']>(key: K, value: Draft['patient'][K]) => { clearMark(key); setDraft((x) => ({ ...x, patient: { ...x.patient, [key]: value } })) }
  const setF = <K extends keyof Draft['form']>(key: K, value: Draft['form'][K]) => { clearMark(key); setDraft((x) => ({ ...x, form: { ...x.form, [key]: value } })) }
  const setIn = (block: 'address' | 'emergency_contact' | 'insurance', key: string, value: string) =>
    setDraft((x) => ({ ...x, patient: { ...x.patient, [block]: { ...(x.patient[block] ?? {}), [key]: value } } }))
  const insurance = p.insurance ?? { company: '', plan: '', member_id: '', group_no: '' }

  /** Changes one cell of one line in the medications, allergies or surgeries table. */
  function setLine<T>(key: 'medications' | 'allergies' | 'surgeries', index: number, patch: Partial<T>) {
    for (const column of Object.keys(patch)) clearMark(`${key}.${index}.${column}`) // Week 7
    setDraft((x) => {
      const lines = [...(x.form[key] as T[])]
      lines[index] = { ...lines[index], ...patch }
      return { ...x, form: { ...x.form, [key]: lines } }
    })
  }
  function removeLine(key: 'medications' | 'allergies' | 'surgeries', index: number) {
    // ── Week 7: the removed line's marks go with it, and the marks of the lines below move up one.
    setMarks((all) => Object.fromEntries(Object.entries(all).flatMap(([name, message]) => {
      const [list, line, column] = name.split('.')
      if (list !== key || line === undefined || Number(line) < index) return [[name, message]]
      return Number(line) === index ? [] : [[`${key}.${Number(line) - 1}.${column}`, message]]
    })))
    // ── end Week 7
    setDraft((x) => ({ ...x, form: { ...x.form, [key]: (x.form[key] as unknown[]).filter((_, i) => i !== index) } }))
  }

  async function save() {
    const missing = missingRequired(d)
    if (missing.length) {
      setError(`Still needed: ${missing.join(', ')}.`)
      return
    }
    setSaving(true)
    setError('')
    try {
      const body = {
        patient: { ...p, insurance: noInsurance ? null : p.insurance },
        form: f,
        scan: scan ? { name: scan.name, type: scan.type, data: await readFileAsBase64(scan) } : null,
      }
      const { patient, warning } = await savePatient(body)
      onSaved(patient, warning)
    } catch (e) {
      setError((e as Error).message)
      setSaving(false)
    }
  }

  return (
    <form
      className="card form editing"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <div className="card-head">
        <h2>Intake form</h2>
        {/* Week 7: once a reading has filled in the form, the label says so in place of the hint. */}
        {read ? <span className="pill ai">AI generated</span> : <span className="muted">Type it in as the patient wrote it</span>}
      </div>

      {/* ── Week 7: the reading's own lines, above the form. Asking happens here too, not in a pop-up. */}
      <div className="scan-reading" aria-live="polite">
        {asking && (
          <div className="read-confirm" role="alertdialog" aria-labelledby="read-confirm-text" onKeyDown={(e) => e.key === 'Escape' && setAsking(false)}>
            <p id="read-confirm-text"><strong>Replace what you typed?</strong> The patient's part of the form is filled in from the scan. The nurse's section stays.</p>
            <div className="chat-confirm-actions">
              <button type="button" className="primary small" onClick={() => void readTheScan()} autoFocus>Replace</button>
              <button type="button" className="secondary small" onClick={() => setAsking(false)}>Keep what I typed</button>
            </div>
          </div>
        )}
        {reading && <p className="muted waiting"><span className="spinner" aria-hidden="true" />Reading the scan...</p>}
        {readError && !reading && <p className="notice error">{readError}</p>}
        {read && !reading && (
          <>
            <p className="notice">
              Filled in from the scan, {read.fileName}. <strong>Compare every box with the paper before you save.</strong>
              {markCount > 0 && ` ${markCount === 1 ? 'One box needs' : `${markCount} boxes need`} you, marked in yellow.`}
            </p>
            <small>
              {read.usage.inputTokens} tokens in · {read.usage.outputTokens} tokens out · {read.usage.totalTokens} billed in total · {read.seconds.toFixed(1)} seconds
              {read.attempts > 1 && ` · ${read.attempts} attempts`}
            </small>
          </>
        )}
      </div>
      {/* The boxes are off while a reading is under way, so nothing typed in those seconds is lost. */}
      <fieldset className="form-fields" disabled={reading}>
      {/* ── end Week 7 */}

      <Section title="Patient">
        <Row label="Name" hint="first, middle initial, last">
          <div className="pair name">
            <input value={p.first_name} onChange={(e) => setP('first_name', e.target.value)} placeholder="First" autoFocus required />
            <input value={p.middle_initial} onChange={(e) => setP('middle_initial', e.target.value)} placeholder="M.I." maxLength={1} aria-invalid={Boolean(marks.middle_initial)} />
            <input value={p.last_name} onChange={(e) => setP('last_name', e.target.value)} placeholder="Last" required />
          </div>
          <Mark message={marks.middle_initial} onClear={() => clearMark('middle_initial')} />
        </Row>
        <Row label="Date of birth · Sex">
          <div className="pair">
            <input type="date" value={p.date_of_birth} onChange={(e) => setP('date_of_birth', e.target.value)} required aria-invalid={Boolean(marks.date_of_birth)} />
            <Choice value={p.sex} options={SEX_OPTIONS} onChange={(v) => setP('sex', v)} blank="Sex" />
          </div>
          <Mark message={marks.date_of_birth} onClear={() => clearMark('date_of_birth')} />
        </Row>
        <Row label="Phone · Email">
          <div className="pair">
            <input value={p.phone} onChange={(e) => setP('phone', e.target.value)} placeholder="555-0100" />
            <input type="email" value={p.email} onChange={(e) => setP('email', e.target.value)} placeholder="name@example.com" />
          </div>
        </Row>
        <Row label="Address">
          <input value={p.address.street} onChange={(e) => setIn('address', 'street', e.target.value)} placeholder="Street" />
          <div className="pair city">
            <input value={p.address.city} onChange={(e) => setIn('address', 'city', e.target.value)} placeholder="City" />
            <input value={p.address.state} onChange={(e) => setIn('address', 'state', e.target.value)} placeholder="State" maxLength={2} />
            <input value={p.address.zip} onChange={(e) => setIn('address', 'zip', e.target.value)} placeholder="ZIP" />
          </div>
        </Row>
        <Row label="Language">
          <div className="pair">
            <Choice value={p.language} options={LANGUAGE_OPTIONS} onChange={(v) => setP('language', v)} blank="Language" marked={Boolean(marks.language)} />
            <label className="check">
              <input type="checkbox" checked={p.interpreter_needed} onChange={(e) => setP('interpreter_needed', e.target.checked)} />
              Interpreter needed
            </label>
          </div>
          <Mark message={marks.language} onClear={() => clearMark('language')} />
        </Row>
        <Row label="Emergency contact" hint="name, relation, phone">
          <div className="pair name">
            <input value={p.emergency_contact.name} onChange={(e) => setIn('emergency_contact', 'name', e.target.value)} placeholder="Name" />
            <input value={p.emergency_contact.relation} onChange={(e) => setIn('emergency_contact', 'relation', e.target.value)} placeholder="Relation" />
            <input value={p.emergency_contact.phone} onChange={(e) => setIn('emergency_contact', 'phone', e.target.value)} placeholder="Phone" />
          </div>
        </Row>
        <Row label="Insurance">
          <label className="check">
            <input type="checkbox" checked={noInsurance} onChange={(e) => { clearMark('no_insurance'); setNoInsurance(e.target.checked) }} />
            None, paying myself
          </label>
          <Mark message={marks.no_insurance} onClear={() => clearMark('no_insurance')} />
          {!noInsurance && (
            <>
              <div className="pair">
                <input value={insurance.company} onChange={(e) => setIn('insurance', 'company', e.target.value)} placeholder="Company" />
                <input value={insurance.plan} onChange={(e) => setIn('insurance', 'plan', e.target.value)} placeholder="Plan" />
              </div>
              <div className="pair">
                <input value={insurance.member_id} onChange={(e) => setIn('insurance', 'member_id', e.target.value)} placeholder="Member ID" />
                <input value={insurance.group_no} onChange={(e) => setIn('insurance', 'group_no', e.target.value)} placeholder="Group number" />
              </div>
            </>
          )}
        </Row>
      </Section>

      <Section title="Visit">
        <Row label="Reason for visit" hint="in the patient's words">
          <textarea value={f.reason} onChange={(e) => setF('reason', e.target.value)} rows={3} required />
        </Row>
        <Row label="When it started"><input value={f.started} onChange={(e) => setF('started', e.target.value)} /></Row>
        <Row label="Better or worse with"><input value={f.better_worse} onChange={(e) => setF('better_worse', e.target.value)} /></Row>
        <Row label="Pain, 0 to 10">
          <select value={f.pain_score === null ? '' : String(f.pain_score)} aria-invalid={Boolean(marks.pain_score)} onChange={(e) => setF('pain_score', e.target.value === '' ? null : Number(e.target.value))}>
            <option value="">Left blank</option>
            {Array.from({ length: 11 }, (_, n) => <option key={n} value={n}>{n}</option>)}
          </select>
          <Mark message={marks.pain_score} onClear={() => clearMark('pain_score')} />
        </Row>
        <Row label="Fever at home"><input value={f.fever_at_home} onChange={(e) => setF('fever_at_home', e.target.value)} placeholder="Not measured, or the number" /></Row>
      </Section>

      <Section title="Symptoms">
        {SYMPTOM_GROUPS.map((g) => (
          <Row key={g.group} label={g.group}>
            <Checks options={g.items} checked={f.symptoms} onChange={(v) => setF('symptoms', v)} />
          </Row>
        ))}
      </Section>

      <Section title="History">
        <Row label="Past conditions"><Checks options={CONDITIONS} checked={f.conditions} onChange={(v) => setF('conditions', v)} /></Row>
        <Row label="Surgeries and hospital stays">
          {f.surgeries.map((s, i) => (
            <div key={i} className="line surgery">
              <input value={s.what} onChange={(e) => setLine('surgeries', i, { what: e.target.value })} placeholder="What" />
              <input value={s.year} onChange={(e) => setLine('surgeries', i, { year: e.target.value })} placeholder="Year" />
              <button type="button" className="link" onClick={() => removeLine('surgeries', i)} aria-label="Remove this line">Remove</button>
            </div>
          ))}
          <button type="button" className="link" onClick={() => setF('surgeries', [...f.surgeries, emptySurgery()])}>Add a line</button>
        </Row>
        <Row label="Family history" hint="parent, brother or sister"><Checks options={FAMILY_HISTORY} checked={f.family_history} onChange={(v) => setF('family_history', v)} /></Row>
      </Section>

      <Section title="Medications">
        <Row label="Current medications" hint="name, dose, how often, last taken, prescribed by">
          <label className="check">
            <input type="checkbox" checked={f.no_medications} onChange={(e) => setF('no_medications', e.target.checked)} />
            I take no medications
          </label>
          <Mark message={marks.no_medications} onClear={() => clearMark('no_medications')} />
          {f.medications.map((m, i) => (
            <div key={i} className="line medication">
              <input value={m.name} onChange={(e) => setLine('medications', i, { name: e.target.value })} placeholder="Medication" />
              <input value={m.dose} onChange={(e) => setLine('medications', i, { dose: e.target.value })} placeholder="Dose" />
              <input value={m.frequency} onChange={(e) => setLine('medications', i, { frequency: e.target.value })} placeholder="How often" />
              <input value={m.last_taken} onChange={(e) => setLine('medications', i, { last_taken: e.target.value })} placeholder="Last taken" />
              <input value={m.prescribed_by} onChange={(e) => setLine('medications', i, { prescribed_by: e.target.value })} placeholder="Prescribed by" />
              <button type="button" className="link" onClick={() => removeLine('medications', i)} aria-label="Remove this line">Remove</button>
            </div>
          ))}
          <button type="button" className="link" onClick={() => setF('medications', [...f.medications, emptyMedication()])}>Add a line</button>
        </Row>
        <Row label="Blood thinner"><Choice value={f.blood_thinner} options={YES_NO_OPTIONS} onChange={(v) => setF('blood_thinner', v)} /></Row>
      </Section>

      <Section title="Allergies">
        <Row label="Allergies" hint="name, reaction, how bad">
          <label className="check">
            <input type="checkbox" checked={f.no_known_allergies} onChange={(e) => setF('no_known_allergies', e.target.checked)} />
            No known allergies
          </label>
          <Mark message={marks.no_known_allergies} onClear={() => clearMark('no_known_allergies')} />
          {f.allergies.map((a, i) => (
            <div key={i} className="line allergy">
              <input value={a.name} onChange={(e) => setLine('allergies', i, { name: e.target.value })} placeholder="Allergic to" />
              <input value={a.reaction} onChange={(e) => setLine('allergies', i, { reaction: e.target.value })} placeholder="Reaction" />
              <Choice value={a.severity} options={SEVERITY_OPTIONS} onChange={(v) => setLine('allergies', i, { severity: v })} blank="How bad" marked={Boolean(marks[`allergies.${i}.severity`])} />
              <button type="button" className="link" onClick={() => removeLine('allergies', i)} aria-label="Remove this line">Remove</button>
              <Mark message={marks[`allergies.${i}.severity`]} onClear={() => clearMark(`allergies.${i}.severity`)} />
            </div>
          ))}
          <button type="button" className="link" onClick={() => setF('allergies', [...f.allergies, emptyAllergy()])}>Add a line</button>
        </Row>
      </Section>

      <Section title="Habits and risk">
        <Row label="Tobacco · Alcohol">
          <div className="pair">
            <Choice value={f.tobacco} options={TOBACCO_OPTIONS} onChange={(v) => setF('tobacco', v)} blank="Tobacco" />
            <Choice value={f.alcohol} options={ALCOHOL_OPTIONS} onChange={(v) => setF('alcohol', v)} blank="Alcohol" />
          </div>
        </Row>
        <Row label="Pregnant or breastfeeding"><Choice value={f.pregnancy} options={PREGNANCY_OPTIONS} onChange={(v) => setF('pregnancy', v)} /></Row>
        <Row label="Recent travel"><input value={f.recent_travel} onChange={(e) => setF('recent_travel', e.target.value)} /></Row>
        <Row label="Contact with anyone ill" hint="in the last two weeks"><input value={f.exposure_ill} onChange={(e) => setF('exposure_ill', e.target.value)} /></Row>
      </Section>

      <Section title="Care">
        <Row label="Regular doctor"><input value={p.primary_care} onChange={(e) => setP('primary_care', e.target.value)} /></Row>
        <Row label="Pharmacy"><input value={p.pharmacy} onChange={(e) => setP('pharmacy', e.target.value)} /></Row>
        <Row label="Prefers to be contacted by"><Choice value={p.preferred_contact} options={CONTACT_OPTIONS} onChange={(v) => setP('preferred_contact', v)} /></Row>
        <Row label="Can come in"><input value={f.preferred_times} onChange={(e) => setF('preferred_times', e.target.value)} /></Row>
      </Section>

      <Section title="Anything else">
        <Row label="In the patient's words"><textarea value={f.notes} onChange={(e) => setF('notes', e.target.value)} rows={2} /></Row>
      </Section>

      <Section title="Nurse's section">
        <Row label="Visit date · Arrived at">
          <div className="pair">
            <input type="date" value={f.visit_date} onChange={(e) => setF('visit_date', e.target.value)} required />
            <input type="time" value={f.arrived_at} onChange={(e) => setF('arrived_at', e.target.value)} required />
          </div>
        </Row>
        <Row label="Vitals at the desk" hint="temperature, pulse, blood pressure, oxygen">
          <div className="pair vitals">
            <input value={f.temperature} onChange={(e) => setF('temperature', e.target.value)} placeholder="98.6 °F" />
            <input value={f.pulse} onChange={(e) => setF('pulse', e.target.value)} placeholder="72" />
            <input value={f.blood_pressure} onChange={(e) => setF('blood_pressure', e.target.value)} placeholder="120/80" />
            <input value={f.oxygen} onChange={(e) => setF('oxygen', e.target.value)} placeholder="98%" />
          </div>
        </Row>
        <Row label="Nurse's note"><textarea value={f.nurse_note} onChange={(e) => setF('nurse_note', e.target.value)} rows={2} /></Row>
      </Section>

      <Section title="Sign-off">
        <Row label="Signed by · At">
          <div className="pair">
            <Choice value={f.signed_by} options={SIGNED_BY_OPTIONS} onChange={(v) => setF('signed_by', v)} blank="Who signed" />
            <input type="time" value={f.signed_at} onChange={(e) => setF('signed_at', e.target.value)} aria-invalid={Boolean(marks.signed_at)} />
          </div>
          <Mark message={marks.signed_at} onClear={() => clearMark('signed_at')} />
        </Row>
      </Section>
      </fieldset>{/* Week 7 */}

      {error && <p className="notice error">{error}</p>}
      <div className="form-actions">
        <button type="submit" className="primary" disabled={saving || reading}>{saving ? 'Saving…' : 'Save patient'}</button>
        <button type="button" className="secondary" onClick={onCancel} disabled={saving}>Cancel</button>
        <span className="muted">{scan ? `Scan attached: ${scan.name}` : 'No scan attached'}{markCount > 0 && ` · ${markCount === 1 ? '1 box is' : `${markCount} boxes are`} still marked`}</span>
      </div>
    </form>
  )
})
