// The draft of a new patient while the nurse types it in, and how it becomes a request.
import { CLINIC_DAY } from '../../lib/clinic'
import { nowClock } from '../../lib/format'
import type { Allergy, Medication, NewPatient, Surgery } from '../../lib/types'

/** Everything the New patient form edits: the patient and today's form, without the scan. */
export type Draft = Pick<NewPatient, 'patient' | 'form'>

/** An empty form, dated today at the clinic, with the arrival time set to the clock. */
export function emptyDraft(): Draft {
  return {
    patient: {
      first_name: '', middle_initial: '', last_name: '', date_of_birth: '', sex: '',
      phone: '', email: '', language: 'English', interpreter_needed: false,
      address: { street: '', city: '', state: '', zip: '' },
      emergency_contact: { name: '', relation: '', phone: '' },
      insurance: { company: '', plan: '', member_id: '', group_no: '' },
      primary_care: '', pharmacy: '', preferred_contact: '',
    },
    form: {
      visit_date: CLINIC_DAY, arrived_at: nowClock(),
      reason: '', started: '', better_worse: '', pain_score: null, fever_at_home: '',
      symptoms: [], conditions: [], surgeries: [], family_history: [],
      medications: [], no_medications: false, blood_thinner: '',
      allergies: [], no_known_allergies: false,
      tobacco: '', alcohol: '', pregnancy: '', recent_travel: '', exposure_ill: '',
      preferred_times: '', notes: '',
      temperature: '', pulse: '', blood_pressure: '', oxygen: '', nurse_note: '',
      signed_by: 'Patient', signed_at: '',
    },
  }
}

export const emptyMedication = (): Medication => ({ name: '', dose: '', frequency: '', last_taken: '', prescribed_by: '' })
export const emptyAllergy = (): Allergy => ({ name: '', reaction: '', severity: '' })
export const emptySurgery = (): Surgery => ({ what: '', year: '' })

/** What must be filled in before Save, in the order the form asks for it. Empty when the draft is ready. */
export function missingRequired(d: Draft): string[] {
  const missing: string[] = []
  if (!d.patient.first_name.trim()) missing.push('first name')
  if (!d.patient.last_name.trim()) missing.push('last name')
  if (!d.patient.date_of_birth) missing.push('date of birth')
  if (!d.patient.sex) missing.push('sex')
  if (!d.form.reason.trim()) missing.push('reason for visit')
  if (!d.form.arrived_at) missing.push('arrival time')
  return missing
}

/** Adds or removes one label in a list of checked boxes. */
export function toggle(list: string[], label: string): string[] {
  return list.includes(label) ? list.filter((x) => x !== label) : [...list, label]
}
