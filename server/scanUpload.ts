// NEW IN WEEK 6. This file did not exist before.
//
// Attaching a scan to a visit that already exists. Week 1 could save a scan only together with a
// new patient; the Week 6 page has an Upload scan button on every visit, so the same saved-file
// code (scans.ts) is reached through one more route. The checks are the ones newPatient.ts makes
// on a scan: a kind this app keeps, and some data.
import { SCAN_TYPES } from './scans.ts'
import type { Result } from './summarize.ts'

export type ScanUploadDeps = {
  /** Whether the visit exists. */
  hasForm: (formId: number) => boolean
  /** Saves the bytes and returns the short name to store (scans.ts saveUpload). */
  save: (formId: number, type: string, base64: string) => string
  /** Writes the short name on the form (db.ts setScanFile). */
  setFile: (formId: number, file: string) => void
}

/** Checks the request and saves the scan. Answers the short name saved, or a sentence. Never throws. */
export function attachScan(formId: number, payload: unknown, deps: ScanUploadDeps): Result {
  if (!Number.isInteger(formId) || formId <= 0) return { status: 400, body: { error: 'The request did not say which visit the scan belongs to.' } }
  const body = (payload ?? {}) as { type?: unknown; data?: unknown }
  const type = typeof body.type === 'string' ? body.type : ''
  if (!SCAN_TYPES[type]) return { status: 400, body: { error: 'A scan can be a JPEG, PNG or WebP image, or a PDF.' } }
  const data = typeof body.data === 'string' ? body.data : ''
  if (!data) return { status: 400, body: { error: 'The scan has no data.' } }
  if (!deps.hasForm(formId)) return { status: 404, body: { error: 'That visit is not in the database.' } }
  try {
    const file = deps.save(formId, type, data)
    deps.setFile(formId, file)
    return { status: 200, body: { scan_file: file } }
  } catch (e) {
    return { status: 400, body: { error: (e as Error).message } }
  }
}
