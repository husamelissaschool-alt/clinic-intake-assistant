// The right card: the intake form as the patient filled it in. Nothing in it is written by AI.
import { longDate } from '../lib/format'
import type { Patient } from '../lib/types'

/** One label and value pair in the form. */
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="field">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

/** The intake form exactly as the patient filled it in. Nothing here is written by AI. */
export function IntakeForm({ patient }: { patient: Patient }) {
  const f = patient.intake
  return (
    <div className="card form">
      <div className="card-head">
        <h2>
          Intake form <span className="record">Record {patient.record_no}</span>
        </h2>
        <span className="pill">In the patient's words</span>
      </div>
      <dl>
        <Field label="Patient">{patient.fullName} · Record {patient.record_no}</Field>
        <Field label="Age · Sex">{patient.age} · {patient.sex} · Born {longDate(patient.date_of_birth)}</Field>
        <Field label="Reason for visit">{f.reason}</Field>
        <Field label="When it started">{f.started} · Discomfort {f.pain_score} out of 10</Field>
        <Field label="Symptoms checked">{f.symptoms.length ? f.symptoms.join(', ') : 'None checked'}</Field>
        <Field label="Current medications">
          {f.medications.length === 0 ? 'None listed' : (
            <ul>
              {f.medications.map((m) => (
                <li key={m.name}>{[m.name, m.dose, m.frequency].join(', ')}{m.note ? ` (${m.note})` : ''}</li>
              ))}
            </ul>
          )}
        </Field>
        <Field label="Allergies">
          {f.allergies.length === 0 ? (f.no_known_allergies ? 'No known allergies' : 'None listed') : (
            <ul>
              {f.allergies.map((a) => <li key={a.name}>{a.name}: {a.reaction}</li>)}
            </ul>
          )}
        </Field>
        <Field label="Past conditions">{f.conditions.length ? f.conditions.join(', ') : 'None checked'}</Field>
        <Field label="Blood thinner · Tobacco">{f.blood_thinner} · {f.tobacco}</Field>
        <Field label="Anything else">{f.notes || 'Nothing added'}</Field>
        <Field label="Emergency contact">
          {patient.emergency_contact.name}, {patient.emergency_contact.relation.toLowerCase()}
          {patient.emergency_contact.phone ? ` · ${patient.emergency_contact.phone}` : ' · no phone given'}
        </Field>
        <Field label="Insurance">
          {patient.insurance ? `${patient.insurance.company} · Member ${patient.insurance.member_id}` : 'None, paying myself'}
        </Field>
      </dl>
      <p className="muted signed">Signed electronically at {patient.signed}</p>
    </div>
  )
}
