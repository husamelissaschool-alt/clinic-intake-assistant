// Loading data for the page. The browser never opens the database itself: it asks our server.
import { toPatients } from './format'
import type { Patient, PatientRow } from './types'

/** Loads today's patients from the server, which reads them from the database (server/db.ts). */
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
