// The right card: one visit's intake form as the patient filled it in, section by section in the
// order of the paper form, with the nurse's section and the sign-off at the end. Nothing in it is
// written by AI. A box the patient left blank shows as "Left blank", because an empty box on a
// paper form is a fact too.
import type { ReactNode } from 'react'
import { clock, longDate } from '../lib/format'
import type { IntakeFormRow, Patient } from '../lib/types'

// ── Week 8 (December 14) ── every row has an id made from its label, so a miss in the Scores panel can
// open the form at that row: "Blood thinner" is #field-blood-thinner. See src/features/scores/missTarget.ts.
/** The id of a form row, from its label. */
export const fieldAnchor = (label: string) => 'field-' + label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
// ── end Week 8

/** One label and value pair in the form. */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="field" id={fieldAnchor(label)}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

/** A section title inside the card, the way the paper form has one. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="form-section">
      <h3>{title}</h3>
      <dl>{children}</dl>
    </div>
  )
}

/** Text as written, or the note that the box was empty. */
function Text({ value, blank = 'Left blank' }: { value: string; blank?: string }) {
  return value ? <>{value}</> : <span className="blank">{blank}</span>
}

/** A list of checked boxes, or the note that none was. */
function Checked({ items, none = 'None checked' }: { items: string[]; none?: string }) {
  return items.length ? <>{items.join(', ')}</> : <span className="blank">{none}</span>
}

/** The intake form exactly as the patient filled it in. `visit` is one of the patient's forms. */
/** `inTab` (Week 6): inside the tabbed panel the tab is the heading, so the card wrapper and its head are left out. */
export function IntakeForm({ patient, visit, inTab }: { patient: Patient; visit: IntakeFormRow; inTab?: boolean }) {
  const f = visit
  const c = patient.emergency_contact
  const a = patient.address
  const addressLine = [a.street, [a.city, a.state].filter(Boolean).join(', '), a.zip].filter(Boolean).join(' · ')
  return (
    <div className={inTab ? 'form in-tab' : 'card form'}>
      {!inTab && (
        <div className="card-head">
          <h2>Intake form</h2>
          <span className="muted">{longDate(f.visit_date)}</span>
        </div>
      )}

      <Section title="Patient">
        <Field label="Name">{patient.first_name} {patient.middle_initial && `${patient.middle_initial}. `}{patient.last_name}</Field>
        <Field label="Record number"><strong>{patient.record_no}</strong></Field>
        <Field label="Date of birth · Sex">{longDate(patient.date_of_birth)} · {patient.sex}</Field>
        <Field label="Phone · Email">
          <Text value={patient.phone} /> · <Text value={patient.email} blank="No email" />
        </Field>
        <Field label="Address"><Text value={addressLine} /></Field>
        <Field label="Language">
          {patient.language}{patient.interpreter_needed ? ' · Interpreter needed' : ''}
        </Field>
        <Field label="Emergency contact">
          {c.name ? <>{c.name}{c.relation && `, ${c.relation.toLowerCase()}`}{c.phone ? ` · ${c.phone}` : ' · no phone given'}</> : <span className="blank">Left blank</span>}
        </Field>
        <Field label="Insurance">
          {patient.insurance
            ? [patient.insurance.company, patient.insurance.plan, patient.insurance.member_id && `Member ${patient.insurance.member_id}`, patient.insurance.group_no && `Group ${patient.insurance.group_no}`].filter(Boolean).join(' · ')
            : 'None, paying myself'}
        </Field>
      </Section>

      <Section title="Visit">
        <Field label="Reason for visit"><Text value={f.reason} /></Field>
        <Field label="When it started"><Text value={f.started} /></Field>
        <Field label="Better or worse with"><Text value={f.better_worse} /></Field>
        <Field label="Pain, 0 to 10">{f.pain_score === null ? <span className="blank">Left blank</span> : `${f.pain_score} out of 10`}</Field>
        <Field label="Fever at home"><Text value={f.fever_at_home} /></Field>
      </Section>

      <Section title="Symptoms">
        <Field label="Boxes checked"><Checked items={f.symptoms} /></Field>
      </Section>

      <Section title="History">
        <Field label="Past conditions"><Checked items={f.conditions} /></Field>
        <Field label="Surgeries and hospital stays">
          {f.surgeries.length ? (
            <ul>{f.surgeries.map((s, i) => <li key={i}>{s.what}{s.year && `, ${s.year}`}</li>)}</ul>
          ) : <span className="blank">None listed</span>}
        </Field>
        <Field label="Family history"><Checked items={f.family_history} /></Field>
      </Section>

      <Section title="Medications">
        <Field label="Current medications">
          {f.medications.length === 0 ? (
            f.no_medications ? 'None, box checked' : <span className="blank">None listed</span>
          ) : (
            <ul>
              {f.medications.map((m, i) => (
                <li key={i}>
                  <strong>{m.name}</strong>{[m.dose, m.frequency].filter(Boolean).map((x) => `, ${x}`).join('')}
                  {(m.last_taken || m.prescribed_by) && (
                    <small className="muted"> · {[m.last_taken && `last taken ${m.last_taken.charAt(0).toLowerCase()}${m.last_taken.slice(1)}`, m.prescribed_by && `from ${m.prescribed_by}`].filter(Boolean).join(' · ')}</small>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Field>
        <Field label="Blood thinner"><Text value={f.blood_thinner} /></Field>
      </Section>

      <Section title="Allergies">
        <Field label="Allergies">
          {f.allergies.length === 0 ? (
            f.no_known_allergies ? 'No known allergies, box checked' : <span className="blank">None listed</span>
          ) : (
            <ul>
              {f.allergies.map((x, i) => (
                <li key={i}><strong>{x.name}</strong>{x.reaction && `: ${x.reaction}`}{x.severity && <small className="muted"> · {x.severity.toLowerCase()}</small>}</li>
              ))}
            </ul>
          )}
        </Field>
      </Section>

      <Section title="Habits and risk">
        <Field label="Tobacco · Alcohol"><Text value={f.tobacco} /> · <Text value={f.alcohol} /></Field>
        <Field label="Pregnant or breastfeeding"><Text value={f.pregnancy} /></Field>
        <Field label="Recent travel"><Text value={f.recent_travel} /></Field>
        <Field label="Contact with anyone ill"><Text value={f.exposure_ill} /></Field>
      </Section>

      <Section title="Care">
        <Field label="Regular doctor"><Text value={patient.primary_care} /></Field>
        <Field label="Pharmacy"><Text value={patient.pharmacy} /></Field>
        <Field label="Prefers to be contacted by"><Text value={patient.preferred_contact} /></Field>
        <Field label="Can come in"><Text value={f.preferred_times} /></Field>
      </Section>

      <Section title="Anything else">
        <Field label="In the patient's words"><Text value={f.notes} blank="Nothing added" /></Field>
      </Section>

      <Section title="Nurse's section">
        <Field label="Arrived at">{clock(f.arrived_at)}</Field>
        <Field label="Vitals at the desk">
          {[f.temperature && `Temp ${f.temperature}`, f.pulse && `Pulse ${f.pulse}`, f.blood_pressure && `BP ${f.blood_pressure}`, f.oxygen && `O₂ ${f.oxygen}`].filter(Boolean).join(' · ') || <span className="blank">Not taken</span>}
        </Field>
        <Field label="Nurse's note"><Text value={f.nurse_note} blank="None" /></Field>
      </Section>

      <p className="muted signed" id={fieldAnchor('Signed')}>
        Signed by {f.signed_by.charAt(0).toLowerCase()}{f.signed_by.slice(1)}{f.signed_at && ` at ${clock(f.signed_at)}`} on {longDate(f.visit_date)}
      </p>
    </div>
  )
}
