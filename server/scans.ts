// Scanned paper forms: where they are kept and how they are named.
//
// Two folders. server/scans/fixtures/ holds the twelve scans that ship with the app, one for each
// sample patient's visit today, and is committed to Git. server/data/scans/uploads/ holds what a
// nurse uploads through the page and, like the database, belongs to this computer and is ignored
// by Git. The database stores only the short name ("fixtures/004-218-2027-01-19.jpg" or
// "uploads/13.jpg"); this file turns it into a real path and back.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
export const FIXTURES_DIR = join(here, 'scans', 'fixtures')
export const UPLOADS_DIR = join(here, 'data', 'scans', 'uploads')

/** The kinds of file a scan may be, and the extension each is saved with. */
export const SCAN_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
}

/** The largest scan the page may upload: 20 MB, which is also the limit for sending one to a model inline. */
export const MAX_SCAN_BYTES = 20 * 1024 * 1024

/** The full path of a scan from the short name stored in the database. */
export function scanPath(file: string): string {
  const [folder, name] = file.split('/')
  // The name is made by this server, never taken from a request, so it can only be one of these two.
  if (folder === 'fixtures') return join(FIXTURES_DIR, name)
  if (folder === 'uploads') return join(UPLOADS_DIR, name)
  throw new Error(`Not a scan file name: ${file}`)
}

/** The content type to serve a scan with, from its extension. */
export function scanContentType(file: string): string {
  const ext = file.slice(file.lastIndexOf('.') + 1).toLowerCase()
  return Object.entries(SCAN_TYPES).find(([, e]) => e === ext)?.[0] ?? 'application/octet-stream'
}

/**
 * Saves an uploaded scan under the form's id and returns the short name to store. The page sends
 * the file as base64 text inside JSON, which is the simplest way to move a file without another
 * package; in Week 7 the same bytes go to the model the same way.
 */
export function saveUpload(formId: number, type: string, base64: string): string {
  const ext = SCAN_TYPES[type]
  if (!ext) throw new Error(`Not a kind of scan this app keeps: ${type}`)
  const bytes = Buffer.from(base64, 'base64')
  if (bytes.length === 0) throw new Error('The scan is empty.')
  if (bytes.length > MAX_SCAN_BYTES) throw new Error('The scan is larger than 20 MB.')
  mkdirSync(UPLOADS_DIR, { recursive: true })
  const name = `${formId}.${ext}`
  writeFileSync(join(UPLOADS_DIR, name), bytes)
  return `uploads/${name}`
}
