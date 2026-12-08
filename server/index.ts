// The server: a small Express app that owns the database and answers the page's requests.
//
// Why have a server at all, when everything runs on one laptop? Because the page in the browser
// must never hold anything secret, and must never be the thing that decides what a user may see.
// The browser asks this server for what it needs and the server decides what to answer. Week 2
// adds the AI call here, key included, and the browser never sees either.
//
// Every Week 2 change in this file sits between a "Week 2" and an "end Week 2" marker, every
// Week 3 change between a "Week 3" and an "end Week 3" marker, and every Week 4 change between a
// "Week 4" and an "end Week 4" marker.
//
// `npm run dev` starts this server together with the page. `npm run dev:api` starts it alone.
import express from 'express'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createPatient, getPatient, getScanFile, listPatients, openDatabase, setScanFile } from './db.ts'
import { checkNewPatient } from './newPatient.ts'
import { MAX_SCAN_BYTES, saveUpload, scanContentType, scanPath } from './scans.ts'
// ── Week 2 ─────────────────────────────────────────────────────────────────────────────────────
import { toPatients } from '../src/lib/format.ts'
import { generateText } from './gemini.ts'
import { getGeminiKey, getGeminiModel, keyStatus, modelStatus, readSettings, writeSettings } from './settings.ts'
import { summarize, type Visit } from './summarize.ts'
// ── end Week 2 ─────────────────────────────────────────────────────────────────────────────────
// ── Week 3 ─────────────────────────────────────────────────────────────────────────────────────
import { listCallsToday, recordCall } from './db.ts'
import { testConnection } from './testConnection.ts'
import { outcomeLabel, totals } from './usage.ts'
import type { CallLimits } from './callModel.ts'
// ── end Week 3 ─────────────────────────────────────────────────────────────────────────────────
// ── Week 4 ─────────────────────────────────────────────────────────────────────────────────────
import { review } from './review.ts'
import { isVersion } from './reviewVersions.ts'
import { getReviewVersion } from './settings.ts'
// ── end Week 4 ─────────────────────────────────────────────────────────────────────────────────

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

// ── Week 2 ─────────────────────────────────────────────────────────────────────────────────────
/** What the Settings panel shows: the model in use and whether a key is saved. Never the key. */
app.get('/api/settings', (_req, res) => {
  res.json({ model: modelStatus(), geminiKey: keyStatus(), reviewPromptVersion: getReviewVersion() /* Week 4 */ })
})

/**
 * Saves what the Settings panel sends: a new key, a new model name, or both. An empty string
 * removes the saved value, which puts the model back on its default. A field left out is not
 * touched, so the panel can change one without resending the other.
 */
app.put('/api/settings', (req, res) => {
  const body = (req.body ?? {}) as { geminiApiKey?: unknown; geminiModel?: unknown; reviewPromptVersion?: unknown }
  const settings = readSettings()
  let changed = false
  // ── Week 4: the teaching control. A number from 1 to 4; anything else is refused.
  if ('reviewPromptVersion' in body) {
    if (!isVersion(body.reviewPromptVersion)) {
      res.status(400).json({ error: 'Send reviewPromptVersion as 1, 2, 3 or 4.' })
      return
    }
    settings.reviewPromptVersion = body.reviewPromptVersion
    changed = true
  }
  // ── end Week 4
  for (const field of ['geminiApiKey', 'geminiModel'] as const) {
    if (!(field in body)) continue
    const value = body[field]
    if (typeof value !== 'string') {
      res.status(400).json({ error: `Send ${field} as text.` })
      return
    }
    const trimmed = value.trim()
    if (trimmed && /\s/.test(trimmed)) {
      res.status(400).json({ error: `A ${field === 'geminiApiKey' ? 'key' : 'model name'} has no spaces in it. Check what you pasted.` })
      return
    }
    if (trimmed) settings[field] = trimmed
    else delete settings[field]
    changed = true
  }
  if (!changed) {
    res.status(400).json({ error: 'Send geminiApiKey, geminiModel or both.' })
    return
  }
  writeSettings(settings)
  res.json({ model: modelStatus(), geminiKey: keyStatus(), reviewPromptVersion: getReviewVersion() /* Week 4 */ })
})

/** One visit and its patient, by the form's id. Twelve patients is small enough to load them all and look. */
function findVisit(formId: number): Visit | undefined {
  for (const patient of toPatients(listPatients(db))) {
    const visit = patient.visits.find((v) => v.id === formId)
    if (visit) return { patient, visit }
  }
  return undefined
}

/**
 * Summarize one visit's intake form. The page sends only the form's id. This route finds the
 * visit, reads the saved key and hands both to the handler, which does the thinking.
 */
app.post('/api/summarize', async (req, res) => {
  const result = await summarize(req.body, {
    findVisit,
    apiKey: getGeminiKey(),
    model: getGeminiModel(),
    // ── Week 3: the adapter is given the feature's limits, and every call leaves a usage record.
    generate,
    record: (row) => recordCall(db, row),
    // ── end Week 3
  })
  res.status(result.status).json(result.body)
})
// ── end Week 2 ─────────────────────────────────────────────────────────────────────────────────

// ── Week 3 ─────────────────────────────────────────────────────────────────────────────────────
/** One real call to the adapter, with the limits the feature chose. Every AI feature uses this. */
function generate(apiKey: string, model: string, system: string, input: string, limits: CallLimits) {
  return generateText({
    apiKey, model, system, input,
    maxOutputTokens: limits.maxOutputTokens,
    timeoutMs: limits.timeoutMs,
    // ── Week 4: the two settings prompt engineering adds. Left out by the Week 2 and 3 features.
    thinkingLevel: limits.thinkingLevel,
    responseSchema: limits.responseSchema,
    // ── end Week 4
  })
}

/** The Test connection button in Settings: one tiny call, and the numbers it produced. */
app.post('/api/test-connection', async (_req, res) => {
  const result = await testConnection({
    apiKey: getGeminiKey(),
    model: getGeminiModel(),
    generate,
    record: (row) => recordCall(db, row),
  })
  res.status(result.status).json(result.body)
})

/** Today's usage records, newest first, with the totals. Numbers and labels only; see usage.ts. */
app.get('/api/usage', (_req, res) => {
  const calls = listCallsToday(db)
  // Each row gets the words for its outcome, so the page shows "Busy (429)" without knowing the codes.
  res.json({ calls: calls.map((c) => ({ ...c, label: outcomeLabel(c.outcome, c.attempts) })), totals: totals(calls) })
})
// ── end Week 3 ─────────────────────────────────────────────────────────────────────────────────

// ── Week 4 ─────────────────────────────────────────────────────────────────────────────────────
/**
 * Intake review: read one visit's form with the review prompt, check the answer, and return the
 * flags and the label. The page sends only the form's id, like Summarize. Which of the four
 * prompts is used comes from the saved settings, never from the page.
 */
app.post('/api/review', async (req, res) => {
  const result = await review(req.body, {
    findVisit,
    apiKey: getGeminiKey(),
    model: getGeminiModel(),
    version: getReviewVersion(),
    generate,
    record: (row) => recordCall(db, row),
  })
  res.status(result.status).json(result.body)
})
// ── end Week 4 ─────────────────────────────────────────────────────────────────────────────────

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
