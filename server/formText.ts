// NEW IN WEEK 2. This file did not exist in the baseline.
//
// Turns one visit's intake form into the plain text the model will read. Keeping this in its own
// file makes two things easy: seeing exactly what is sent to the provider, and changing or testing
// it without touching the request code.
import { ageOn, longDate } from '../src/lib/format.ts'
import type { IntakeFormRow, Patient } from '../src/lib/types.ts'

/**
 * Builds the text that is sent for summarizing. It carries what a summary needs and nothing that
 * says who the patient is. The name, date of birth, phone, email, address, emergency contact,
 * insurance, regular doctor and pharmacy are left out: they add nothing to the answer and should
 * not leave this computer if they do not have to. This is the privacy decision of the week, and it
 * is made here, on the server. The age is sent instead of the date of birth.
 *
 * One labeled line per field, in the order of the paper form, so the model (and a person reading
 * the test output) can tell which value is which. A box the patient left blank is sent as
 * "left blank": an empty box is a fact, and the model is told not to fill it in.
 */
export function formText(patient: Patient, visit: IntakeFormRow): string {
  const f = visit
  // A free-text box, or the note that it was empty.
  const text = (value: string) => value || 'left blank'
  // Checkbox lists become "a; b; c", or the word "none" when nothing was checked.
  const list = (items: string[]) => (items.length ? items.join('; ') : 'none')
  // Each medication becomes "name, dose, frequency, last taken ..., from ...", skipping empty parts.
  const medication = (m: IntakeFormRow['medications'][number]) =>
    [m.name, m.dose, m.frequency, m.last_taken && `last taken ${m.last_taken}`, m.prescribed_by && `from ${m.prescribed_by}`].filter(Boolean).join(', ')
  const allergy = (a: IntakeFormRow['allergies'][number]) => `${a.name}${a.reaction || a.severity ? ` (${[a.reaction, a.severity].filter(Boolean).join(', ')})` : ''}`
  const vitals = [f.temperature && `temperature ${f.temperature}`, f.pulse && `pulse ${f.pulse}`, f.blood_pressure && `blood pressure ${f.blood_pressure}`, f.oxygen && `oxygen ${f.oxygen}`].filter(Boolean)

  return [
    `Patient: ${ageOn(patient.date_of_birth, f.visit_date)}-year-old ${patient.sex.toLowerCase()}`,
    `Language: ${patient.language}${patient.interpreter_needed ? ', interpreter needed' : ''}`,
    `Form filled in by: ${f.signed_by.toLowerCase()}`,
    `Reason for visit: ${text(f.reason)}`,
    `When it started: ${text(f.started)}`,
    `Better or worse with: ${text(f.better_worse)}`,
    `Pain now: ${f.pain_score === null ? 'left blank' : `${f.pain_score} out of 10`}`,
    `Fever measured at home: ${text(f.fever_at_home)}`,
    `Symptoms checked: ${list(f.symptoms)}`,
    `Past conditions checked: ${list(f.conditions)}`,
    `Surgeries and hospital stays: ${list(f.surgeries.map((s) => (s.year ? `${s.what} (${s.year})` : s.what)))}`,
    `Family history checked: ${list(f.family_history)}`,
    // Three cases: medications listed, the "I take no medications" box ticked, or nothing filled in.
    `Medications: ${f.medications.length ? list(f.medications.map(medication)) : f.no_medications ? 'none, box checked' : 'none listed'}`,
    `Takes a blood thinner: ${text(f.blood_thinner)}`,
    // The same three cases for allergies.
    `Allergies: ${f.allergies.length ? list(f.allergies.map(allergy)) : f.no_known_allergies ? 'no known allergies, box checked' : 'none listed'}`,
    `Tobacco: ${text(f.tobacco)}`,
    `Alcohol: ${text(f.alcohol)}`,
    `Pregnant or breastfeeding: ${text(f.pregnancy)}`,
    `Recent travel: ${text(f.recent_travel)}`,
    `Contact with anyone ill: ${text(f.exposure_ill)}`,
    `Anything else, in the patient's words: ${f.notes || 'nothing added'}`,
    `Vitals taken at the desk: ${vitals.length ? vitals.join(', ') : 'not taken'}`,
    `Nurse's note: ${f.nurse_note || 'none'}`,
  ].join('\n')
}

// ── Week 5: Ask about this patient sends who the patient is, too ──
/**
 * The form text for Ask about this patient: the details that say who the patient is, then the
 * same lines formText() gives. Summarize and Review still leave these details out (the Week 2
 * decision). The chat card sends them because a nurse asks about them ("What is his phone
 * number?"), and an assistant that cannot see them can only say so. A real clinic would send
 * them only to a provider that has signed a HIPAA business associate agreement with it. The
 * patients in this app are invented, so the course can send them to the free Gemini key.
 */
export function formTextWithDetails(patient: Patient, visit: IntakeFormRow): string {
  const p = patient
  const blank = (value: string) => value || 'left blank'
  const name = [p.first_name, p.middle_initial && `${p.middle_initial.replace(/\.$/, '')}.`, p.last_name].filter(Boolean).join(' ')
  const address = [p.address.street, p.address.city, [p.address.state, p.address.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')
  const contact = p.emergency_contact
  const emergency = [contact.name, contact.relation, contact.phone].filter(Boolean).join(', ')
  const insurance = p.insurance
    ? [p.insurance.company, p.insurance.plan, p.insurance.member_id && `member ${p.insurance.member_id}`, p.insurance.group_no && `group ${p.insurance.group_no}`].filter(Boolean).join(', ')
    : 'none'
  return [
    `Name: ${name}`,
    `Record number: ${p.record_no}`,
    `Date of birth: ${longDate(p.date_of_birth)}`,
    `Visit date: ${longDate(visit.visit_date)}`,
    `Phone: ${blank(p.phone)}`,
    `Email: ${blank(p.email)}`,
    `Preferred contact: ${blank(p.preferred_contact)}`,
    `Address: ${blank(address)}`,
    `Emergency contact: ${blank(emergency)}`,
    `Insurance: ${insurance}`,
    `Regular doctor: ${blank(p.primary_care)}`,
    `Pharmacy: ${blank(p.pharmacy)}`,
    formText(patient, visit),
  ].join('\n')
}
// ── end Week 5 ──
