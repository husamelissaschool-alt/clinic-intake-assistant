import type { ReactNode } from 'react'
import { longDate } from '../lib/format'
import type { Patient } from '../lib/types'

/** The strip above the form. Later weeks put their buttons in `actions`. */
export function PatientHeader({ patient, actions }: { patient: Patient; actions?: ReactNode }) {
  return (
    <div className="card patient-head">
      <span className="avatar large">{patient.initials}</span>
      <div className="grow">
        <h2>{patient.fullName}</h2>
        <p className="muted">
          {patient.sex}, {patient.age} · Born {longDate(patient.date_of_birth)} · Record {patient.record_no}
        </p>
      </div>
      {actions}
    </div>
  )
}
