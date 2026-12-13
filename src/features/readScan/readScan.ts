// NEW IN WEEK 7. This file did not exist before.
//
// The browser side of Read the scan: one request to our own server with the scan, and the function
// that puts what comes back into the New patient form. Notice what is NOT here: no prompt, no
// model name, no key, and no saving. The answer fills in a draft the nurse can still change.
import type { NewPatient, ScanMark, ScanReading } from '../../lib/types.ts'

/** What the New patient form edits (the same shape as Draft in newPatient.ts). */
type Draft = Pick<NewPatient, 'patient' | 'form'>

/** What the server sends back: the reading, the boxes to look at, and the numbers. */
export type ScanResult = {
  reading: ScanReading
  marks: ScanMark[]
  usage: { inputTokens: number; outputTokens: number; totalTokens: number; thoughtTokens?: number }
  seconds: number
  attempts: number
}

/** Asks the server to read one scan. `data` is the file as base64. Throws a short, safe message on failure. */
export async function requestReadScan(type: string, data: string): Promise<ScanResult> {
  let response: Response
  try {
    response = await fetch('/api/read-scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, data }),
    })
  } catch {
    throw new Error('Could not reach the server. Is npm run dev still running?')
  }
  const reply = (await response.json().catch(() => null)) as { error?: unknown } | null
  if (!response.ok) {
    throw new Error(typeof reply?.error === 'string' ? reply.error : 'The assistant could not be reached. Try again in a moment.')
  }
  return reply as unknown as ScanResult
}

/**
 * The draft with the patient's part of the form taken from the reading. The nurse's part stays as
 * it is: the visit date, the arrival time, the vitals and the nurse's note are never read from a scan.
 */
export function toDraft(r: ScanReading, current: Draft): Draft {
  const { visit_date, arrived_at, temperature, pulse, blood_pressure, oxygen, nurse_note } = current.form
  return {
    patient: {
      first_name: r.first_name, middle_initial: r.middle_initial, last_name: r.last_name,
      date_of_birth: r.date_of_birth, sex: r.sex, phone: r.phone, email: r.email,
      language: r.language, interpreter_needed: r.interpreter_needed,
      address: { street: r.street, city: r.city, state: r.state, zip: r.zip },
      emergency_contact: { name: r.emergency_name, relation: r.emergency_relation, phone: r.emergency_phone },
      insurance: { company: r.insurance_company, plan: r.insurance_plan, member_id: r.insurance_member_id, group_no: r.insurance_group_no },
      primary_care: r.primary_care, pharmacy: r.pharmacy, preferred_contact: r.preferred_contact,
    },
    form: {
      visit_date, arrived_at,
      reason: r.reason, started: r.started, better_worse: r.better_worse, pain_score: r.pain_score, fever_at_home: r.fever_at_home,
      symptoms: r.symptoms, conditions: r.conditions, surgeries: r.surgeries, family_history: r.family_history,
      medications: r.medications, no_medications: r.no_medications, blood_thinner: r.blood_thinner,
      allergies: r.allergies, no_known_allergies: r.no_known_allergies,
      tobacco: r.tobacco, alcohol: r.alcohol, pregnancy: r.pregnancy, recent_travel: r.recent_travel, exposure_ill: r.exposure_ill,
      preferred_times: r.preferred_times, notes: r.notes,
      temperature, pulse, blood_pressure, oxygen, nurse_note,
      signed_by: r.signed_by, signed_at: r.signed_at,
    },
  }
}

/** Whether the patient's part of two drafts is the same: how the page knows that the nurse has typed something. */
export function samePatientPart(a: Draft, b: Draft): boolean {
  const patientPart = ({ patient, form }: Draft) => {
    const { visit_date: _date, arrived_at: _time, temperature: _t, pulse: _p, blood_pressure: _b, oxygen: _o, nurse_note: _n, ...rest } = form
    return JSON.stringify([patient, rest])
  }
  return patientPart(a) === patientPart(b)
}
