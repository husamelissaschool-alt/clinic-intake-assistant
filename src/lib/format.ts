import type { Patient, PatientRow } from './types.ts'

/** 09:42 or 09:42:00 becomes 9:42 AM. */
export function clock(time: string): string {
  const [h, m] = time.split(':').map(Number)
  const hour = h % 12 === 0 ? 12 : h % 12
  return `${hour}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

/** 1968-03-14 becomes March 14, 1968. */
export function longDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
}

/** Age in whole years on the day of the visit. */
export function ageOn(birth: string, on: string): number {
  const [by, bm, bd] = birth.split('-').map(Number)
  const [y, m, d] = on.split('-').map(Number)
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0)
}

/** Turns a database row into the shape the screens use. Rows without an intake form are skipped. */
export function toPatients(rows: PatientRow[]): Patient[] {
  return rows
    .filter((r) => r.intake_forms.length > 0)
    .map(({ intake_forms, ...r }) => {
      const intake = intake_forms[0]
      return {
        ...r,
        intake,
        fullName: `${r.first_name} ${r.last_name}`,
        initials: `${r.first_name[0]}${r.last_name[0]}`,
        age: ageOn(r.date_of_birth, intake.visit_date),
        arrived: clock(intake.arrived_at),
        signed: clock(intake.signed_at),
      }
    })
    .sort((a, b) => a.intake.arrived_at.localeCompare(b.intake.arrived_at))
}
