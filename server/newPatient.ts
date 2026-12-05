// Checking what the page sends when a nurse saves a new patient.
//
// The page builds the request, but the server never trusts the shape of what arrives: a browser
// extension, a typo in a later week, or a student's experiment can send anything. Every field is
// read out by name, given its type, and defaulted when missing, so what reaches the database is
// always a complete record. Only a handful of fields are required, because a paper form with half
// its boxes blank is still a form the nurse has to save.
import type { Allergy, IntakeFormRow, Medication, NewPatient, Surgery } from '../src/lib/types.ts'
import { SCAN_TYPES } from './scans.ts'

type Checked = { ok: true; value: NewPatient } | { ok: false; error: string }

const DATE = /^\d{4}-\d{2}-\d{2}$/
const TIME = /^\d{2}:\d{2}$/

/** Reads the request body into a NewPatient, or says what is wrong with it in one sentence. */
export function checkNewPatient(body: unknown): Checked {
  if (!isRecord(body) || !isRecord(body.patient) || !isRecord(body.form)) {
    return { ok: false, error: 'Send a patient and a form.' }
  }
  const p = body.patient
  const f = body.form

  const first_name = str(p.first_name).trim()
  const last_name = str(p.last_name).trim()
  if (!first_name || !last_name) return { ok: false, error: 'The patient needs a first and a last name.' }
  const date_of_birth = str(p.date_of_birth)
  if (!DATE.test(date_of_birth)) return { ok: false, error: 'The date of birth must be a date (YYYY-MM-DD).' }
  const sex = str(p.sex).trim()
  if (!sex) return { ok: false, error: 'Choose a sex.' }

  const visit_date = str(f.visit_date)
  if (!DATE.test(visit_date)) return { ok: false, error: 'The visit date must be a date (YYYY-MM-DD).' }
  const arrived_at = str(f.arrived_at)
  if (!TIME.test(arrived_at)) return { ok: false, error: 'The arrival time must be a time (HH:MM).' }
  const reason = str(f.reason).trim()
  if (!reason) return { ok: false, error: 'The reason for the visit cannot be empty.' }
  const signed_at = str(f.signed_at)
  if (signed_at && !TIME.test(signed_at)) return { ok: false, error: 'The signing time must be a time (HH:MM).' }

  const pain = f.pain_score
  let pain_score: number | null = null
  if (pain !== null && pain !== undefined && pain !== '') {
    pain_score = Number(pain)
    if (!Number.isInteger(pain_score) || pain_score < 0 || pain_score > 10) {
      return { ok: false, error: 'The pain score must be a whole number from 0 to 10.' }
    }
  }

  let scan: NewPatient['scan'] = null
  if (body.scan !== null && body.scan !== undefined) {
    if (!isRecord(body.scan)) return { ok: false, error: 'The scan must have a name, a type and the file data.' }
    const type = str(body.scan.type)
    if (!SCAN_TYPES[type]) return { ok: false, error: 'A scan can be a JPEG, PNG or WebP image, or a PDF.' }
    const data = str(body.scan.data)
    if (!data) return { ok: false, error: 'The scan has no data.' }
    scan = { name: str(body.scan.name), type, data }
  }

  const insurance = isRecord(p.insurance)
    ? { company: str(p.insurance.company), plan: str(p.insurance.plan), member_id: str(p.insurance.member_id), group_no: str(p.insurance.group_no) }
    : null
  const address = isRecord(p.address) ? p.address : {}
  const contact = isRecord(p.emergency_contact) ? p.emergency_contact : {}

  const form: Omit<IntakeFormRow, 'id' | 'scan_file'> = {
    visit_date, arrived_at, reason,
    started: str(f.started), better_worse: str(f.better_worse), pain_score, fever_at_home: str(f.fever_at_home),
    symptoms: strings(f.symptoms),
    conditions: strings(f.conditions),
    surgeries: list(f.surgeries, (s): Surgery => ({ what: str(s.what), year: str(s.year) })).filter((s) => s.what || s.year),
    family_history: strings(f.family_history),
    medications: list(f.medications, (m): Medication => ({
      name: str(m.name), dose: str(m.dose), frequency: str(m.frequency), last_taken: str(m.last_taken), prescribed_by: str(m.prescribed_by),
    })).filter((m) => m.name),
    no_medications: f.no_medications === true,
    blood_thinner: str(f.blood_thinner),
    allergies: list(f.allergies, (a): Allergy => ({ name: str(a.name), reaction: str(a.reaction), severity: str(a.severity) })).filter((a) => a.name),
    no_known_allergies: f.no_known_allergies === true,
    tobacco: str(f.tobacco), alcohol: str(f.alcohol), pregnancy: str(f.pregnancy), recent_travel: str(f.recent_travel), exposure_ill: str(f.exposure_ill),
    preferred_times: str(f.preferred_times),
    notes: str(f.notes),
    temperature: str(f.temperature), pulse: str(f.pulse), blood_pressure: str(f.blood_pressure), oxygen: str(f.oxygen), nurse_note: str(f.nurse_note),
    signed_by: str(f.signed_by) || 'Patient', signed_at,
  }

  return {
    ok: true,
    value: {
      patient: {
        first_name, middle_initial: str(p.middle_initial).trim().slice(0, 1).toUpperCase(), last_name, date_of_birth, sex,
        phone: str(p.phone), email: str(p.email), language: str(p.language) || 'English', interpreter_needed: p.interpreter_needed === true,
        address: { street: str(address.street), city: str(address.city), state: str(address.state), zip: str(address.zip) },
        emergency_contact: { name: str(contact.name), relation: str(contact.relation), phone: str(contact.phone) },
        insurance: insurance && (insurance.company || insurance.member_id) ? insurance : null,
        primary_care: str(p.primary_care), pharmacy: str(p.pharmacy), preferred_contact: str(p.preferred_contact),
      },
      form,
      scan,
    },
  }
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x)
}

/** A string, or '' for anything that is not one. Numbers are allowed because an input may send one. */
function str(x: unknown): string {
  if (typeof x === 'string') return x
  if (typeof x === 'number') return String(x)
  return ''
}

/** A list of non-empty strings, or [] for anything else. */
function strings(x: unknown): string[] {
  return Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string' && s !== '') : []
}

/** A list of records read with `read`, or [] for anything else. */
function list<T>(x: unknown, read: (r: Record<string, unknown>) => T): T[] {
  return Array.isArray(x) ? x.filter(isRecord).map(read) : []
}
