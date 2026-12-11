// NEW IN WEEK 6. This file did not exist before.
//
// Upload scan on a patient's page: attach a scanned form to a visit that already exists. The file
// travels the way it does from the New patient screen, as base64 inside JSON, to the new route
// POST /api/scans/:formId. The server checks the kind and the size and writes the file's name on
// the form; the page then shows it in the Scanned form tab.
import { readFileAsBase64 } from '../../lib/data'

/** Sends one file for one visit. Resolves to the short name the server stored, or throws a sentence. */
export async function uploadScan(formId: number, file: File): Promise<string> {
  const data = await readFileAsBase64(file)
  let response: Response
  try {
    response = await fetch(`/api/scans/${formId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: file.type, data }),
    })
  } catch {
    throw new Error('Could not reach the server. The scan was not saved.')
  }
  const reply = (await response.json().catch(() => ({}))) as { scan_file?: string; error?: string }
  if (!response.ok || !reply.scan_file) throw new Error(reply.error ?? `The server could not save the scan (status ${response.status}).`)
  return reply.scan_file
}
