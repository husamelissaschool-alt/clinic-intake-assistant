// NEW IN WEEK 4. This file did not exist before.
//
// One fictional visit and one answer that is right in every way, shared by the Week 4 tests. Not a
// test file itself (its name does not end in .test.ts), so the tests that import it do not run
// each other's tests twice.
import { toPatients } from '../../src/lib/format.ts'
import type { IntakeFormRow, PatientRow } from '../../src/lib/types.ts'
import { formText } from '../formText.ts'
import type { ReviewAnswer } from '../reviewSchema.ts'
import type { Visit } from '../summarize.ts'

/** One fictional visit: a cough, one inhaler, the "no known allergies" box ticked. */
const form: IntakeFormRow = {
  id: 7, visit_date: '2027-01-19', arrived_at: '09:00',
  reason: 'Cough for a week.', started: 'A week ago', better_worse: '', pain_score: 2, fever_at_home: '',
  symptoms: ['Cough'], conditions: ['Asthma or COPD'], surgeries: [], family_history: [],
  medications: [{ name: 'Albuterol', dose: '2 puffs', frequency: 'As needed', last_taken: 'This morning', prescribed_by: 'Dr. Example' }],
  no_medications: false, blood_thinner: 'No',
  allergies: [], no_known_allergies: true,
  tobacco: 'Never', alcohol: '', pregnancy: 'Does not apply', recent_travel: '', exposure_ill: '',
  preferred_times: 'Afternoons', notes: 'Using it more than usual.',
  temperature: '99.1 °F', pulse: '', blood_pressure: '', oxygen: '',
  nurse_note: '', signed_by: 'Patient', signed_at: '08:55', scan_file: null,
}
export const row: PatientRow = {
  id: 'p1', record_no: '000-001', first_name: 'Nadia', middle_initial: '', last_name: 'Farouk',
  date_of_birth: '1980-01-01', sex: 'Female', phone: '555-0100', email: 'test@example.com', language: 'English', interpreter_needed: false,
  address: { street: '12 Example Lane', city: 'Port Ellery', state: 'CA', zip: '93888' },
  emergency_contact: { name: 'Someone Close', relation: 'Friend', phone: '555-0101' },
  insurance: { company: 'Example Plan', plan: 'Basic', member_id: 'MEMBER-123', group_no: 'GRP-1' },
  primary_care: 'Dr. Regular, Elsewhere Clinic', pharmacy: 'Corner Pharmacy', preferred_contact: 'Email',
  intake_forms: [form],
}
const patient = toPatients([row])[0]
export const visit: Visit = { patient, visit: patient.intake }
export const text = formText(patient, patient.intake)

/** An answer that is right in every way. The tests below break one thing at a time. */
export const good: ReviewAnswer = {
  flags: [{
    finding: 'The form lists an inhaler in use beside a cough that has lasted a week.',
    from_the_form: ['Albuterol, 2 puffs, As needed, last taken This morning', 'Cough for a week.'],
  }],
  urgency_reason: 'The form reports "Cough for a week." and an inhaler "last taken This morning".',
  urgency: 'soon',
}
