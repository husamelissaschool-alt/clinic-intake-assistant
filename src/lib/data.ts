// Talking to the server. The browser never opens the database itself: it asks our server, which
// reads and writes SQLite (server/db.ts). Every function here throws a short message that is safe
// to show on the page.
import { toPatients } from './format'
import type { NewPatient, Patient, PatientRow } from './types'

/** Loads every patient from the server. */
export async function loadPatients(): Promise<Patient[]> {
  let response: Response
  try {
    response = await fetch('/api/patients')
  } catch {
    throw new Error('Could not reach the server. Start the app with npm run dev.')
  }
  if (!response.ok) {
    throw new Error(`The server could not load the patients (status ${response.status}). Is the API running? npm run dev starts it.`)
  }
  return toPatients((await response.json()) as PatientRow[])
}

/**
 * Saves a new patient with today's form and the scan, if one was uploaded. Returns the patient
 * as the list shows it, and a warning when the record was saved but the scan was not.
 */
export async function savePatient(body: NewPatient): Promise<{ patient: Patient; warning?: string }> {
  let response: Response
  try {
    response = await fetch('/api/patients', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  } catch {
    throw new Error('Could not reach the server. Nothing was saved.')
  }
  const reply = (await response.json().catch(() => ({}))) as { patient?: PatientRow; warning?: string; error?: string }
  if (!response.ok || !reply.patient) {
    throw new Error(reply.error ?? `The server could not save the patient (status ${response.status}).`)
  }
  return { patient: toPatients([reply.patient])[0], warning: reply.warning }
}

/** Reads a file the nurse picked into base64, the form a scan travels in. */
export function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.onerror = () => reject(new Error('Could not read the file.'))
    reader.readAsDataURL(file)
  })
}
