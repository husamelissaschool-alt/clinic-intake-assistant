// The server: a small Express app that owns the database and answers the page's requests.
//
// Why have a server at all, when everything runs on one laptop? Because the page in the browser
// must never hold anything secret, and must never be the thing that decides what a user may see.
// The browser asks this server for what it needs and the server decides what to answer. Later
// weeks add AI calls here, keys included, and the browser never sees them.
//
// `npm run dev` starts this server together with the page. `npm run dev:api` starts it alone.
import express from 'express'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createPatient, getPatient, getScanFile, listPatients, openDatabase, setScanFile } from './db.ts'
import { checkNewPatient } from './newPatient.ts'
import { MAX_SCAN_BYTES, saveUpload, scanContentType, scanPath } from './scans.ts'

/** The port the server listens on. Vite forwards /api requests here (see vite.config.ts). */
const PORT = Number(process.env.API_PORT ?? 8787)

const db = openDatabase()
const app = express()
// A scan travels inside the JSON as base64 text, which is a third larger than the file, so the
// body limit sits above the 20 MB a scan may be.
app.use(express.json({ limit: Math.ceil(MAX_SCAN_BYTES * 1.4) }))

/** A quick way to see that the server is up: open http://localhost:8787/api/health */
app.get('/api/health', (_req, res) => {
  res.json({ ok: true })
})

/** Every patient with their intake forms, newest first. The page calls this once when it opens. */
app.get('/api/patients', (_req, res) => {
  res.json(listPatients(db))
})

/**
 * A new patient with today's form, from the New patient screen. The body is checked field by
 * field (newPatient.ts), the patient and form are written, and if a scan came along it is saved
 * under the form's id and its name written on the form. Answers with the patient as the list shows it.
 */
app.post('/api/patients', (req, res) => {
  const checked = checkNewPatient(req.body)
  if (!checked.ok) {
    res.status(400).json({ error: checked.error })
    return
  }
  const { patient, form, scan } = checked.value
  const created = createPatient(db, { patient, form })
  if (scan) {
    try {
      setScanFile(db, created.formId, saveUpload(created.formId, scan.type, scan.data))
    } catch (e) {
      // The record is saved; only the scan is not. Say so, rather than lose the typing.
      res.status(201).json({ patient: getPatient(db, created.id), warning: `Saved without the scan: ${(e as Error).message}` })
      return
    }
  }
  res.status(201).json({ patient: getPatient(db, created.id) })
})

/** The scanned paper form of one visit, as the image or PDF it was uploaded as. */
app.get('/api/scans/:formId', (req, res) => {
  const file = getScanFile(db, Number(req.params.formId))
  if (!file) {
    res.status(404).json({ error: 'This visit has no scan.' })
    return
  }
  const path = scanPath(file)
  if (!existsSync(path)) {
    res.status(404).json({ error: 'The scan file is missing from this computer.' })
    return
  }
  res.type(scanContentType(file)).sendFile(path)
})

// After `npm run build`, the finished page sits in dist/ and this server serves it too, so
// `npm start` gives one address for the whole app. While developing, Vite serves the page
// instead and forwards every /api request here.
const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist')
if (existsSync(dist)) {
  app.use(express.static(dist))
  app.use((_req, res) => {
    res.sendFile(join(dist, 'index.html'))
  })
}

app.listen(PORT, () => {
  console.log(`API listening on http://localhost:${PORT}`)
})
