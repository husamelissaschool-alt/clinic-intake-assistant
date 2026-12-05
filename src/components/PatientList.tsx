// The left card: today's patients in order of arrival, and the New patient button above them.
// Clicking a row selects that patient.
import type { Patient } from '../lib/types'

type Props = {
  patients: Patient[]
  selectedId: string | null
  onSelect: (id: string) => void
  /** Opens the empty form for a walk-in. Off while that form is already open. */
  onNew: () => void
  adding: boolean
}

export function PatientList({ patients, selectedId, onSelect, onNew, adding }: Props) {
  return (
    <section className="card list" aria-label="Today's patients">
      <div className="card-head">
        <div>
          <h2>Today's patients</h2>
          <span className="muted">In order of arrival</span>
        </div>
        <button type="button" className="primary small" onClick={onNew} disabled={adding}>
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
          New patient
        </button>
      </div>
      <ul>
        {patients.map((p) => (
          <li key={p.id}>
            <button className={p.id === selectedId && !adding ? 'row selected' : 'row'} onClick={() => onSelect(p.id)}>
              <span className="avatar">{p.initials}</span>
              <span className="who">
                <strong>{p.fullName}</strong>
                <small>Record {p.record_no}{p.visits.length > 1 && ` · ${p.visits.length - 1} earlier ${p.visits.length === 2 ? 'visit' : 'visits'}`}</small>
              </span>
              <span className="time">{p.arrived}</span>
            </button>
          </li>
        ))}
      </ul>
      {/* Pinned to the bottom, so the card can be as tall as the form beside it without looking empty. */}
      <p className="list-foot">{patients.length} patients this morning</p>
    </section>
  )
}
