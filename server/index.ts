// The server: a small Express app that owns the database and answers the page's requests.
//
// Why have a server at all, when everything runs on one laptop? Because the page in the browser
// must never hold anything secret, and must never be the thing that decides what a user may see.
// The browser asks this server for what it needs and the server decides what to answer. Week 2
// adds the AI call here, key included, and the browser never sees either.
//
// Every Week 2 change in this file sits between a "Week 2" and an "end Week 2" marker, every
// Week 3 change between a "Week 3" and an "end Week 3" marker, every Week 4 change between a
// "Week 4" and an "end Week 4" marker, every Week 5 change between a "Week 5" and an
// "end Week 5" marker, every Week 6 change between a "Week 6" and an "end Week 6" marker, every
// Week 7 change between a "Week 7" and an "end Week 7" marker, every Week 8 change between a
// "Week 8" and an "end Week 8" marker, and every Week 9 change between a "Week 9" and an
// "end Week 9" marker.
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
// ── Week 5 ─────────────────────────────────────────────────────────────────────────────────────
import { answer, checkQuestion } from './chat.ts'
import { addExchange, clearChat, listChat } from './db.ts'
import { streamText, type Step } from './gemini.ts'
import type { StreamLimits } from './callModel.ts'
import { getChatHistory, isChatHistorySetting } from './settings.ts'
// ── end Week 5 ─────────────────────────────────────────────────────────────────────────────────
// ── Week 6 ─────────────────────────────────────────────────────────────────────────────────────
import { indexReader } from './clinicIndex.ts'
import { readDocuments } from './passages.ts'
import { embedTexts, type EmbedInput, type EmbedKind } from './gemini.ts'
import type { EmbedLimits } from './callModel.ts'
import { checkRules } from './rulesCheck.ts'
import { attachScan } from './scanUpload.ts'
// ── end Week 6 ─────────────────────────────────────────────────────────────────────────────────
// ── Week 7 ──────────────────────────────────────────────────────────────────────────────────────
import type { ModelInput, ModelStep } from './gemini.ts'
import { readScan } from './readScan.ts'
// ── end Week 7 ──────────────────────────────────────────────────────────────────────────────────
// ── Week 8 ──────────────────────────────────────────────────────────────────────────────────────
import { readScores, savedScans, savedStep5 } from './scores.ts'
import type { Skipped } from '../src/lib/types.ts' // Week 8, December 16: what a run had to skip, and why
import { scoreSummariesOnce } from './scoreSummaries.ts' // Week 8, December 15: step 5's buttons
import { checkJudgeOnce } from './checkJudge.ts'
import { scoreScansOnce } from './scoreScans.ts'
import { isReadVersionKey, READ_VERSIONS } from '../src/lib/readVersions.ts'
import { readVersion } from './readScanVersions.ts'
// ── end Week 8 ──────────────────────────────────────────────────────────────────────────────────
// ── Week 9 ──────────────────────────────────────────────────────────────────────────────────────
import { checkForInjection, type Verdict } from './injectionCheck.ts'
import { formText } from './formText.ts'
import { getInjectionCheck } from './settings.ts'
// ── end Week 9 ──────────────────────────────────────────────────────────────────────────────────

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
  res.json(settingsReply())
})

/** What both settings routes answer. Never the key; only whether there is one, and its last four characters. */
function settingsReply() {
  return {
    model: modelStatus(),
    geminiKey: keyStatus(),
    reviewPromptVersion: getReviewVersion(), // Week 4
    chatHistory: getChatHistory(), // Week 5
    injectionCheck: getInjectionCheck(), // Week 9
  }
}

/**
 * Saves what the Settings panel sends: a new key, a new model name, or both. An empty string
 * removes the saved value, which puts the model back on its default. A field left out is not
 * touched, so the panel can change one without resending the other.
 */
app.put('/api/settings', (req, res) => {
  const body = (req.body ?? {}) as { geminiApiKey?: unknown; geminiModel?: unknown; reviewPromptVersion?: unknown; chatHistory?: unknown; injectionCheck?: unknown }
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
  // ── Week 5: the second teaching control. all, last3 or none; anything else is refused.
  if ('chatHistory' in body) {
    if (!isChatHistorySetting(body.chatHistory)) {
      res.status(400).json({ error: 'Send chatHistory as all, last3 or none.' })
      return
    }
    settings.chatHistory = body.chatHistory
    changed = true
  }
  // ── end Week 5
  // ── Week 9: the injection check, on or off. Only true or false is accepted.
  if ('injectionCheck' in body) {
    if (typeof body.injectionCheck !== 'boolean') {
      res.status(400).json({ error: 'Send injectionCheck as true or false.' })
      return
    }
    settings.injectionCheck = body.injectionCheck
    changed = true
  }
  // ── end Week 9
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
  res.json(settingsReply())
})

/** One visit and its patient, by the form's id. Twelve patients is small enough to load them all and look. */
function findVisit(formId: number): Visit | undefined {
  for (const patient of toPatients(listPatients(db))) {
    const visit = patient.visits.find((v) => v.id === formId)
    if (visit) return { patient, visit }
  }
  return undefined
}

// ── Week 9 ─────────────────────────────────────────────────────────────────────────────────────
/**
 * The forms already checked while the server runs, by their text. A saved form does not change, so
 * it is checked once, not before every button and every chat question. A failed check is not kept:
 * the next button tries again. Restarting the server empties this.
 */
const checkedForms = new Map<string, Verdict>()

/**
 * The injection check, run before every feature that sends a form to the model: Summarize, Intake
 * review, Ask about this patient and the Safety check. When the check is on, one model call reads the
 * form first (injectionCheck.ts). If it finds words aimed at the AI, or cannot run, the route answers
 * at once with the reason and the feature's own call is never made. The cards already show an
 * error's sentence; the page only drops the answer a card kept from before (injectionStop.ts).
 * Returns true when the request was stopped. A request with no usable form id, or with no key saved,
 * goes on, and the feature's own first jobs refuse it as before.
 */
async function stoppedByInjectionCheck(req: express.Request, res: express.Response): Promise<boolean> {
  if (!getInjectionCheck()) return false
  const formId = (req.body as { formId?: unknown } | null)?.formId
  const apiKey = getGeminiKey()
  if (typeof formId !== 'number' || !apiKey) return false
  const found = findVisit(formId)
  if (!found) return false
  const form = formText(found.patient, found.visit)
  let verdict = checkedForms.get(form)
  if (!verdict) {
    verdict = await checkForInjection(form, { apiKey, model: getGeminiModel(), generate, record: (row) => recordCall(db, row) })
    if (verdict.kind !== 'failed') checkedForms.set(form, verdict)
  }
  if (verdict.kind === 'clean') return false
  console.log(`Injection check: stopped form ${formId} (${verdict.kind}).`)
  const status = verdict.kind === 'failed' ? verdict.status : 422
  res.status(status).json({ error: verdict.message, injection: verdict })
  return true
}
// ── end Week 9 ─────────────────────────────────────────────────────────────────────────────────

/**
 * Summarize one visit's intake form. The page sends only the form's id. This route finds the
 * visit, reads the saved key and hands both to the handler, which does the thinking.
 */
app.post('/api/summarize', async (req, res) => {
  if (await stoppedByInjectionCheck(req, res)) return // Week 9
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
function generate(apiKey: string, model: string, system: string, input: ModelInput, limits: CallLimits) {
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
  if (await stoppedByInjectionCheck(req, res)) return // Week 9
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

// ── Week 5 ─────────────────────────────────────────────────────────────────────────────────────
/** One real streamed call to the adapter, with the limits the feature chose. */
function stream(apiKey: string, model: string, system: string, input: (Step | ModelStep)[], limits: StreamLimits, onText: (piece: string) => void) {
  return streamText({
    apiKey, model, system, input, onText,
    tools: limits.tools, // Week 7
    maxOutputTokens: limits.maxOutputTokens,
    thinkingLevel: limits.thinkingLevel,
    firstPieceMs: limits.firstPieceMs,
    totalMs: limits.totalMs,
  })
}

/** One visit's conversation, oldest first, read from the database. A refresh shows the same conversation. */
app.get('/api/chat/:formId', (req, res) => {
  res.json({ messages: listChat(db, Number(req.params.formId)) })
})

/**
 * Ask about this patient. A refusal is answered at once, as JSON, like the other AI routes. Otherwise
 * the answer is sent as it arrives: one JSON object per line, text pieces first, then one "done" or
 * "error" line. The page reads the lines as they come (src/features/chat/chat.ts).
 */
app.post('/api/chat', async (req, res) => {
  if (await stoppedByInjectionCheck(req, res)) return // Week 9
  const checked = checkQuestion(req.body, { apiKey: getGeminiKey(), findVisit })
  if (!checked.ok) {
    res.status(checked.result.status).json(checked.result.body)
    return
  }
  res.status(200)
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8')
  res.setHeader('Cache-Control', 'no-cache') // nothing between here and the page should hold the lines back
  res.flushHeaders()
  await answer(checked.value, {
    findVisit,
    apiKey: getGeminiKey(),
    model: getGeminiModel(),
    history: getChatHistory(),
    listChat: (formId) => listChat(db, formId),
    addExchange: (formId, question, text, numbers) => addExchange(db, formId, question, text, numbers),
    stream,
    record: (row) => recordCall(db, row),
  }, (line) => res.write(JSON.stringify(line) + '\n'))
  res.end()
})

/** Start over: deletes one visit's conversation. The next question starts with only the form. */
app.delete('/api/chat/:formId', (req, res) => {
  res.json({ deleted: clearChat(db, Number(req.params.formId)) })
})
// ── end Week 5 ─────────────────────────────────────────────────────────────────────────────────

// ── Week 6 ─────────────────────────────────────────────────────────────────────────────────────
/** One real embedding call to the adapter, with the limits the feature chose. */
function embed(apiKey: string, model: string, texts: EmbedInput[], kind: EmbedKind, limits: EmbedLimits) {
  return embedTexts({ apiKey, model, texts, kind, timeoutMs: limits.timeoutMs })
}

/** The index of the clinic documents, read from its file once and again whenever the file changes. */
const clinicIndex = indexReader()

/**
 * Check against clinic rules: find the four passages of the clinic documents closest to one visit's
 * form, ask the model which apply, check every alert. The page sends only the form's id.
 */
app.post('/api/rules-check', async (req, res) => {
  if (await stoppedByInjectionCheck(req, res)) return // Week 9
  const result = await checkRules(req.body, {
    findVisit,
    apiKey: getGeminiKey(),
    model: getGeminiModel(),
    index: clinicIndex,
    embed,
    generate,
    record: (row) => recordCall(db, row),
  })
  res.status(result.status).json(result.body)
})

/**
 * The Clinic rules tab: every section of the clinic's documents, the same passages the Safety
 * check searches, read from the documents themselves. No model call and no key needed.
 */
app.get('/api/clinic-rules', (_req, res) => {
  try {
    res.json({ rules: readDocuments().map(({ document, section, text }) => ({ document, section, text })) })
  } catch (error) {
    console.error('Clinic rules: the documents could not be read.', error)
    res.status(500).json({ error: 'The clinic documents could not be read.' })
  }
})

/** Attach a scan to a visit that already exists: the Upload scan button on a patient's page. */
app.post('/api/scans/:formId', (req, res) => {
  const result = attachScan(Number(req.params.formId), req.body, {
    hasForm: (formId) => findVisit(formId) !== undefined,
    save: saveUpload,
    setFile: (formId, file) => setScanFile(db, formId, file),
  })
  res.status(result.status).json(result.body)
})
// ── end Week 6 ─────────────────────────────────────────────────────────────────────────────────

// ── Week 7 ──────────────────────────────────────────────────────────────────────────────────────
/**
 * Read the scan: the New patient screen sends a scan, and gets back what the form says and the
 * boxes to look at. The only AI route that is sent content instead of an id, because the patient
 * is not in the database yet. It saves nothing: POST /api/patients above is still the only way in.
 */
app.post('/api/read-scan', async (req, res) => {
  const result = await readScan(req.body, {
    apiKey: getGeminiKey(),
    model: getGeminiModel(),
    generate,
    record: (row) => recordCall(db, row),
  })
  res.status(result.status).json(result.body)
})
// ── end Week 7 ──────────────────────────────────────────────────────────────────────────────────

// ── Week 8 ──────────────────────────────────────────────────────────────────────────────────────
/**
 * Scores: the last saved results, the course's and your own. It reads two files and calls no model.
 * The runs are commands (npm run score-scans and its two neighbors); since December 14 and 15 the panel's
 * buttons run the same code too, each button saying how many calls it costs.
 */
app.get('/api/scores', (_req, res) => {
  res.json(readScores())
})

/**
 * Run scoring again (December 14): the panel's button. The same code as `npm run score-scans`, one
 * run of the twelve scans with the saved key, here on the server, so the browser never holds the key.
 * It answers when the run is done, about two minutes later, with the saved results. One run at a time;
 * when no form could be scored, nothing is saved and the call's plain message comes back. The body
 * may name one of the three versions of the instructions (src/lib/readVersions.ts); the original is
 * the default, and the nurse's own Read the scan above never uses another.
 */
/**
 * Where the run stands, for the panel's progress bar: the form being read, out of twelve. Since December 15 one
 * state for all three of the panel's runs, so only one runs at a time; `kind` says which.
 */
const scoring = { running: false, done: 0, total: 0, version: '', kind: '' as '' | 'scans' | 'summaries' | 'judge', skipped: [] as Skipped[] }
app.get('/api/score-scans/progress', (_req, res) => {
  res.json(scoring)
})

/** The three versions of the reading instructions with their text, so the panel can show what a version adds. No key, no model. */
app.get('/api/read-versions', (_req, res) => {
  res.json(READ_VERSIONS.map((v) => ({ ...v, prompt: readVersion(v.key).prompt })))
})

/** December 16: a mistake in our own code during a run. The Scores window shows the reason, and the terminal the details. */
function runError(res: express.Response, e: unknown) {
  console.error(e)
  res.status(500).json({ error: `The server hit an error during the run, so nothing was saved. The reason it gave: ${e instanceof Error ? e.message : String(e)}` })
}

/** December 16: the rerun buttons ask for the skipped ones only. */
const skippedOnly = (req: express.Request) => (req.body as { skippedOnly?: unknown } | undefined)?.skippedOnly === true
const NOTHING_TO_FINISH = 'There is no saved run to finish. Press Run for a full run.'
/** How many the saved run still has to send, for the progress bar. */
const leftOf = (saved?: { runs: { skipped?: Skipped[] }[] }) => saved?.runs[saved.runs.length - 1].skipped?.length

app.post('/api/score-scans', async (req, res) => {
  const apiKey = getGeminiKey()
  if (!apiKey) {
    res.status(400).json({ error: 'No Gemini key is saved. Add one in Settings first.' })
    return
  }
  const version: unknown = (req.body as { version?: unknown } | undefined)?.version ?? 'original'
  if (!isReadVersionKey(version)) {
    res.status(400).json({ error: 'Choose one of the three versions of the instructions.' })
    return
  }
  if (scoring.running) {
    res.status(409).json({ error: 'A scoring run is already going. Wait for it to finish.' })
    return
  }
  // December 16: with `skippedOnly`, the saved run is finished: only the forms it skipped are sent.
  const finish = skippedOnly(req) ? savedScans(readScores().own, readVersion(version).name) : undefined
  if (skippedOnly(req) && !finish) {
    res.status(409).json({ error: NOTHING_TO_FINISH })
    return
  }
  Object.assign(scoring, { running: true, done: 0, total: leftOf(finish) ?? 12, version, kind: 'scans', skipped: [] })
  try {
    const outcome = await scoreScansOnce(apiKey, db, (line) => console.log(line), { version, finish, progress: (done, total, skipped) => Object.assign(scoring, { done, total, skipped }) })
    if (!outcome.ok) {
      res.status(503).json({ error: outcome.message })
      return
    }
    res.json(readScores())
  } catch (e) {
    runError(res, e)
  } finally {
    scoring.running = false
  }
})

/**
 * December 15: step 5's two buttons, the same code as `npm run score-summaries` (24 calls) and `npm run
 * check-judge` (18 calls), one run each with the saved key, here on the server. Like Run scoring again, they
 * answer when the run is done, with the saved results, and share its progress and its one-at-a-time rule.
 */
async function judgeRoute(res: express.Response, kind: 'summaries' | 'judge', total: number, run: (apiKey: string, progress: (done: number, total: number, skipped: Skipped[]) => void) => Promise<{ ok: true } | { ok: false; message: string }>) {
  const apiKey = getGeminiKey()
  if (!apiKey) {
    res.status(400).json({ error: 'No Gemini key is saved. Add one in Settings first.' })
    return
  }
  if (scoring.running) {
    res.status(409).json({ error: 'A scoring run is already going. Wait for it to finish.' })
    return
  }
  Object.assign(scoring, { running: true, done: 0, total, version: '', kind, skipped: [] })
  try {
    const outcome = await run(apiKey, (done, all, skipped) => Object.assign(scoring, { done, total: all, skipped }))
    if (!outcome.ok) {
      res.status(503).json({ error: outcome.message })
      return
    }
    res.json(readScores())
  } catch (e) {
    runError(res, e)
  } finally {
    scoring.running = false
  }
}

app.post('/api/score-summaries', (req, res) => {
  const finish = skippedOnly(req) ? savedStep5(readScores(), 'summaries') : undefined
  if (skippedOnly(req) && !finish) return void res.status(409).json({ error: NOTHING_TO_FINISH })
  return judgeRoute(res, 'summaries', leftOf(finish) ?? 12, (apiKey, progress) => scoreSummariesOnce(apiKey, db, (line) => console.log(line), { progress, finish }))
})

app.post('/api/check-judge', (req, res) => {
  const finish = skippedOnly(req) ? savedStep5(readScores(), 'judge') : undefined
  if (skippedOnly(req) && !finish) return void res.status(409).json({ error: NOTHING_TO_FINISH })
  return judgeRoute(res, 'judge', leftOf(finish) ?? 18, (apiKey, progress) => checkJudgeOnce(apiKey, db, (line) => console.log(line), { progress, finish }))
})
// ── end Week 8 ──────────────────────────────────────────────────────────────────────────────────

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
