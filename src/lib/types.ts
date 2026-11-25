// The shape of a row as it comes from the database (and from the bundled sample data).
export type Medication = { name: string; dose: string; frequency: string; note: string }
export type Allergy = { name: string; reaction: string }

export type IntakeFormRow = {
  visit_date: string            // 2027-01-19
  arrived_at: string            // 09:42 or 09:42:00
  signed_at: string
  reason: string
  started: string
  pain_score: number
  symptoms: string[]
  conditions: string[]
  medications: Medication[]
  allergies: Allergy[]
  no_known_allergies: boolean
  blood_thinner: string
  tobacco: string
  notes: string
  preferred_times: string
}

export type PatientRow = {
  id: string
  record_no: string
  first_name: string
  middle_initial: string
  last_name: string
  date_of_birth: string         // 1968-03-14
  sex: string
  phone: string
  email: string
  language: string
  emergency_contact: { name: string; relation: string; phone: string }
  insurance: { company: string; plan: string; member_id: string; group_no: string } | null
  intake_forms: IntakeFormRow[]
}

// What the screens use: one patient with today's intake form.
export type Patient = Omit<PatientRow, 'intake_forms'> & {
  fullName: string
  initials: string
  age: number
  arrived: string               // 9:42 AM
  signed: string
  intake: IntakeFormRow
}
