// NEW IN WEEK 2. This file did not exist in the baseline.
//
// Turns a patient record into the plain text the model will read. Keeping this in its own file
// makes two things easy: seeing exactly what is sent to the provider, and changing or testing it
// without touching the request code.
import type { Patient } from '../src/lib/types.ts'

/**
 * Builds the text that is sent for summarizing. It carries only what a summary needs.
 * The patient's name, phone, email, emergency contact and insurance numbers are left out,
 * because they add nothing to the answer and should not leave this computer if they do not
 * have to. This is the privacy decision of the week, and it is made here, on the server.
 *
 * One labeled line per field, so the model (and a person reading the test output) can tell
 * which value is which.
 */
export function formText(patient: Patient): string {
  const f = patient.intake
  // Checkbox lists become "a; b; c", or the word "none" when nothing was checked.
  const list = (items: string[]) => (items.length ? items.join('; ') : 'none')
  return [
    `Patient: ${patient.age}-year-old ${patient.sex.toLowerCase()}`,
    `Reason for visit: ${f.reason}`,
    `When it started: ${f.started}`,
    `Discomfort now: ${f.pain_score} out of 10`,
    `Symptoms checked: ${list(f.symptoms)}`,
    `Conditions checked: ${list(f.conditions)}`,
    // Each medication becomes "name, dose, frequency, note", skipping any part that is empty.
    `Medications: ${list(f.medications.map((m) => [m.name, m.dose, m.frequency, m.note].filter(Boolean).join(', ')))}`,
    // Three cases: allergies listed, the "no known allergies" box ticked, or nothing filled in.
    `Allergies: ${f.allergies.length ? list(f.allergies.map((a) => `${a.name} (${a.reaction})`)) : f.no_known_allergies ? 'no known allergies' : 'none listed'}`,
    `Takes a blood thinner: ${f.blood_thinner}`,
    `Tobacco use: ${f.tobacco}`,
    `Anything else: ${f.notes || 'nothing added'}`,
  ].join('\n')
}
