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
import { listPatients, openDatabase } from './db.ts'
// ── Week 2 ─────────────────────────────────────────────────────────────────────────────────────
import { toPatients } from '../src/lib/format.ts'
import { generateText } from './gemini.ts'
import { getGeminiKey, getGeminiModel, keyStatus, modelStatus, readSettings, writeSettings } from './settings.ts'
import { summarize } from './summarize.ts'
// ── end Week 2 ─────────────────────────────────────────────────────────────────────────────────
// ── Week 3 ─────────────────────────────────────────────────────────────────────────────────────
import { listCallsToday, recordCall } from './db.ts'
import { testConnection } from './testConnection.ts'
import { outcomeLabel, totals } from './usage.ts'
import type { CallLimits } from './callModel.ts'
// ── end Week 3 ─────────────────────────────────────────────────────────────────────────────────
// ── Week 4 ─────────────────────────────────────────────────────────────────────────────────────
import { intake } from './intake.ts'
import { getUrgencyVersion } from './settings.ts'
import { isVersion } from './urgencyVersions.ts'
// ── end Week 4 ─────────────────────────────────────────────────────────────────────────────────

/** The port the server listens on. Vite forwards /api requests here (see vite.config.ts). */
const PORT = Number(process.env.API_PORT ?? 8787)

const db = openDatabase()
const app = express()
app.use(express.json())

/** A quick way to see that the server is up: open http://localhost:8787/api/health */
app.get('/api/health', (_req, res) => {
  res.json({ ok: true })
})

/** Today's patients with their intake forms. The page calls this once when it opens. */
app.get('/api/patients', (_req, res) => {
  res.json(listPatients(db))
})

// ── Week 2 ─────────────────────────────────────────────────────────────────────────────────────
/** What the Settings panel shows: the model in use and whether a key is saved. Never the key. */
app.get('/api/settings', (_req, res) => {
  res.json({ model: modelStatus(), geminiKey: keyStatus(), urgencyPromptVersion: getUrgencyVersion() /* Week 4 */ })
})

/**
 * Saves what the Settings panel sends: a new key, a new model name, or both. An empty string
 * removes the saved value, which puts the model back on its default. A field left out is not
 * touched, so the panel can change one without resending the other.
 */
app.put('/api/settings', (req, res) => {
  const body = (req.body ?? {}) as { geminiApiKey?: unknown; geminiModel?: unknown; urgencyPromptVersion?: unknown }
  const settings = readSettings()
  let changed = false
  // ── Week 4: the teaching control. A number from 1 to 4; anything else is refused.
  if ('urgencyPromptVersion' in body) {
    if (!isVersion(body.urgencyPromptVersion)) {
      res.status(400).json({ error: 'Send urgencyPromptVersion as 1, 2, 3 or 4.' })
      return
    }
    settings.urgencyPromptVersion = body.urgencyPromptVersion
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
  res.json({ model: modelStatus(), geminiKey: keyStatus(), urgencyPromptVersion: getUrgencyVersion() /* Week 4 */ })
})

/**
 * Summarize one patient's intake form. The page sends only the patient id. This route finds the
 * patient, reads the saved key and hands both to the handler, which does the thinking.
 */
app.post('/api/summarize', async (req, res) => {
  const result = await summarize(req.body, {
    // Six patients is small enough to load them all and pick one. A bigger clinic would query by id.
    findPatient: (id) => toPatients(listPatients(db)).find((p) => p.id === id),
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
/** One real call to the adapter, with the limits the feature chose. Both AI features use this. */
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
 * Structured intake: read one patient's form with the urgency prompt, check the answer, and return
 * the fields and the flag. The page sends only the patient id. Which of the four prompts is used
 * comes from the saved settings, never from the page.
 */
app.post('/api/intake', async (req, res) => {
  const result = await intake(req.body, {
    findPatient: (id) => toPatients(listPatients(db)).find((p) => p.id === id),
    apiKey: getGeminiKey(),
    model: getGeminiModel(),
    version: getUrgencyVersion(),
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
