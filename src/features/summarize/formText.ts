import type { Patient } from '../../lib/types'

/**
 * Builds the text that is sent for summarizing. It carries only what a summary needs.
 * The patient's name, address, phone, email, emergency contact and insurance numbers are left out,
 * because they add nothing to the answer and should not travel if they do not have to.
 */
export function formText(patient: Patient): string {
  const f = patient.intake
  const list = (items: string[]) => (items.length ? items.join('; ') : 'none')
  return [
    `Patient: ${patient.age}-year-old ${patient.sex.toLowerCase()}`,
    `Reason for visit: ${f.reason}`,
    `When it started: ${f.started}`,
    `Discomfort now: ${f.pain_score} out of 10`,
    `Symptoms checked: ${list(f.symptoms)}`,
    `Conditions checked: ${list(f.conditions)}`,
    `Medications: ${list(f.medications.map((m) => [m.name, m.dose, m.frequency, m.note].filter(Boolean).join(', ')))}`,
    `Allergies: ${f.allergies.length ? list(f.allergies.map((a) => `${a.name} (${a.reaction})`)) : f.no_known_allergies ? 'no known allergies' : 'none listed'}`,
    `Takes a blood thinner: ${f.blood_thinner}`,
    `Tobacco use: ${f.tobacco}`,
    `Anything else: ${f.notes || 'nothing added'}`,
  ].join('\n')
}
