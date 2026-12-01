// The left card: today's patients in order of arrival. Clicking a row selects that patient.
import type { Patient } from '../lib/types'

type Props = { patients: Patient[]; selectedId: string | null; onSelect: (id: string) => void }

export function PatientList({ patients, selectedId, onSelect }: Props) {
  return (
    <section className="card list" aria-label="Today's patients">
      <div className="card-head">
        <h2>Today's patients</h2>
        <span className="muted">In order of arrival</span>
      </div>
      <ul>
        {patients.map((p) => (
          <li key={p.id}>
            <button className={p.id === selectedId ? 'row selected' : 'row'} onClick={() => onSelect(p.id)}>
              <span className="avatar">{p.initials}</span>
              <span className="who">
                <strong>{p.fullName}</strong>
                <small>Record {p.record_no} · Form received</small>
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
