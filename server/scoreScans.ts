// NEW IN WEEK 8. This file did not exist before.
//
// Score the scans: read the twelve sample forms with the code behind the Read the scan button, and
// count the boxes that match the typed records. The rules for a match are in scoreReading.ts.
//
// Run with:  npm run score-scans
// More runs:  npm run score-scans -- --runs 3
// Two versions, one thing changed:
//   npm run score-scans -- --compare severity    "How bad" as a fixed choice, not as handwriting
//   npm run score-scans -- --compare thinking    the model thinks before it answers
//   npm run score-scans -- --compare model       another model
//
// One run is 12 calls and takes about two minutes. A comparison is 24. The results are saved on your
// computer, and the Scores panel shows them.
import { readFileSync } from 'node:fs'
import { SEVERITY_OPTIONS } from '../src/lib/formLists.ts'
import { range, rangeOf } from '../src/lib/ranges.ts'
import type { Patient, ScanReading, ScanRun, ScanScores, Scores, Skipped } from '../src/lib/types.ts'
import type { CallLimits } from './callModel.ts'
import { openDatabase, recordCall } from './db.ts'
import { readScan, type ReadVersion } from './readScan.ts'
import { readVersion } from './readScanVersions.ts'
import type { ReadVersionKey } from '../src/lib/readVersions.ts'
import { READ_SCAN_SCHEMA } from './readScanSchema.ts'
import { scanContentType, scanPath } from './scans.ts'
import { cannotFinish, finishScans } from './mergeRuns.ts'
import { addCall, costLine, generate, keyOrExit, noCost, option, pause, runsAsked, samplePatients, saveFinished, saveScores, runRetry } from './scores.ts'
import { answerKey, paperNotes, scoreReading } from './scoreReading.ts'
import { getGeminiModel } from './settings.ts'
import type { Result } from './summarize.ts'

/** Read the scan's schema with one change: "How bad" may only be one of the three words, or empty. */
const FIXED_SEVERITY = structuredClone(READ_SCAN_SCHEMA) as { properties: { allergies: { items: { properties: Record<string, object> } } } }
FIXED_SEVERITY.properties.allergies.items.properties.severity = { type: 'string', enum: [...SEVERITY_OPTIONS, ''] }

/** One thing that is different in the second version. Nothing in the app changes; the change lasts for the run. */
type Change = { label: string; limits?: Partial<CallLimits>; model?: string }

/** The comparisons. To try one of your own, add a line. Change one thing at a time, or you cannot say what helped. */
export const CHANGES: Record<string, Change> = {
  severity: { label: 'severity as a fixed choice', limits: { responseSchema: FIXED_SEVERITY } },
  thinking: { label: 'thinking set to high', limits: { thinkingLevel: 'high', maxOutputTokens: 8000 } },
  model: { label: 'read by gemini-3.1-flash-lite', model: 'gemini-3.1-flash-lite' },
}

/** What a run needs from outside, so the tests can hand it a stand-in for the model. */
export type RunDeps = { read: (patient: Patient) => Promise<Result>; wait: () => Promise<void>; print: (line: string) => void }

/**
 * One run: every form read once, scored and printed. A form whose call failed is named and left out,
 * of the matches and of the total, because a call that failed says nothing about how well the model reads.
 */
export async function runScans(patients: Patient[], deps: RunDeps): Promise<{ run: ScanRun; misses: ScanScores['misses'] }> {
  const run: ScanRun = { forms: 0, fields: 0, matched: 0, paper: 0, model: 0, cost: noCost() }
  const misses: ScanScores['misses'] = []
  for (const patient of patients) {
    const name = `${patient.record_no} ${patient.fullName}`.padEnd(27)
    const result = await deps.read(patient)
    if (result.status !== 200) {
      addCall(run.cost, null)
      ;(run.skipped ??= []).push({ name: patient.fullName, why: String(result.body.error) })
      deps.print(`  ${name} NOT SCORED: ${result.body.error}`)
    } else {
      addCall(run.cost, result.body)
      const score = scoreReading(result.body.reading as ScanReading, answerKey(patient, patient.intake), paperNotes(patient.record_no))
      run.forms++
      run.fields += score.fields
      run.matched += score.matched
      deps.print(`  ${name} ${score.matched} of ${score.fields}`)
      for (const miss of score.misses) {
        run[miss.whose]++
        misses.push({ patient: patient.fullName, ...miss })
        deps.print(`      ${miss.whose === 'paper' ? 'the paper' : 'THE MODEL'}  ${miss.field}: the record says ${quote(miss.record)}, read as ${quote(miss.read)}`)
      }
    }
    await deps.wait()
  }
  const left = patients.length - run.forms
  if (left > 0) deps.print(`  ${run.forms} of ${patients.length} forms scored. ${left} left out, because the call failed.`)
  deps.print(`  ${run.matched} of ${run.fields} match. ${run.fields - run.matched} to look at: ${run.paper} from the paper, ${run.model} from the model.`)
  deps.print(`  Cost: ${costLine(run.cost)}.\n`)
  return { run, misses }
}

const quote = (text: string) => (text === 'empty' ? 'nothing' : `"${text}"`)

// ── Week 8, December 14 ── the panel's "Run scoring again" button runs the same scoring, once.
type Db = Parameters<typeof recordCall>[0]

/** The Read the scan call for one patient's fixture scan: the saved key, the model, and for a comparison one thing changed. */
function readerFor(apiKey: string, db: Db, { limits: changed, model, version }: { limits?: Partial<CallLimits>; model: string; version?: ReadVersion }) {
  return (patient: Patient) => {
    const file = patient.intake.scan_file!
    return readScan({ type: scanContentType(file), data: readFileSync(scanPath(file)).toString('base64') }, {
      apiKey, model, version, retry: runRetry(), record: (row) => recordCall(db, row),
      generate: (key, m, system, input, limits) => generate(key, m, system, input, { ...limits, ...changed }),
    })
  }
}

/** `finish` (December 16) is a saved run that skipped forms: only those are sent, and their results are added to it. What one run from the button needs from outside; the tests hand in stand-ins for the model, the pause and the file. `version` is the dropdown's pick. */
export type OnceDeps = { read?: RunDeps['read']; wait?: RunDeps['wait']; save?: (part: Partial<Scores>) => void; version?: ReadVersionKey; finish?: ScanScores; progress?: (done: number, total: number, skipped: Skipped[]) => void }

/**
 * One run of the twelve scans, exactly as `npm run score-scans` does it, for the panel's button: read,
 * score, save, and hand back the result. When no form could be scored (a wrong key, or Google busy for
 * every call) nothing is saved and the last call's message comes back instead, so the panel keeps the
 * old numbers and says why.
 */
export async function scoreScansOnce(apiKey: string, db: Db, print: (line: string) => void, deps: OnceDeps = {}): Promise<{ ok: true; scans: ScanScores } | { ok: false; message: string }> {
  const model = getGeminiModel()
  const { finish } = deps
  const left = finish?.runs[finish.runs.length - 1].skipped
  const problem = finish && cannotFinish(left, finish.model, model)
  if (problem) return { ok: false, message: problem }
  const patients = samplePatients().filter((p) => !finish || left!.some((s) => s.name === p.fullName))
  const version = readVersion(deps.version ?? 'original')
  const readOne = deps.read ?? readerFor(apiKey, db, { model, version })
  let failure = ''
  let done = 0
  const skipped: Skipped[] = []
  const read = async (patient: Patient) => {
    const result = await readOne(patient)
    if (result.status !== 200) {
      failure = String(result.body.error)
      skipped.push({ name: patient.fullName, why: failure })
    }
    deps.progress?.(++done, patients.length, skipped) // the panel's progress bar, one step a form
    return result
  }
  print(`Read the scan, ${model}, ${version.name}, from the Scores panel${finish ? `, only the ${patients.length} skipped` : ''}`)
  const { run, misses } = await runScans(patients, { read, wait: deps.wait ?? pause, print })
  if (run.forms === 0) return { ok: false, message: failure || 'No form could be scored.' }
  const scans: ScanScores = finish ? finishScans(finish, run, misses) : { at: new Date().toISOString(), model, runs: [run], misses, version: version.name }
  if (deps.save) deps.save({ scans })
  else if (finish) saveFinished(scans)
  else saveScores({ scans })
  return { ok: true, scans }
}
// ── end Week 8, December 14

async function main() {
  const apiKey = keyOrExit()
  const runs = runsAsked()
  const asked = option('--compare')
  const change = asked === undefined ? undefined : CHANGES[asked]
  if (process.argv.includes('--compare') && !change) {
    console.error(`Compare with what? Choose one: ${Object.keys(CHANGES).join(', ')}.`)
    process.exit(1)
  }
  const db = openDatabase() // for the AI usage panel only; the patients come from samplePatients()
  const patients = samplePatients()

  /** The same forms, the same code as the button, `runs` times. A change is laid over the limits of each call. */
  const score = async (label: string, { limits: changed, model = getGeminiModel() }: Omit<Change, 'label'> = {}): Promise<ScanScores> => {
    const read = readerFor(apiKey, db, { limits: changed, model })
    const done: ScanRun[] = []
    let misses: ScanScores['misses'] = []
    for (let i = 1; i <= runs; i++) {
      console.log(`${label}, ${model}, run ${i} of ${runs}`)
      const result = await runScans(patients, { read, wait: pause, print: console.log })
      done.push(result.run)
      misses = result.misses
    }
    return { at: new Date().toISOString(), model, runs: done, misses }
  }

  console.log(`Scoring ${patients.length} scans. ${patients.length * runs * (change ? 2 : 1)} calls, about ${Math.ceil((patients.length * runs * (change ? 2 : 1) * 9) / 60)} minutes.\n`)
  const before = await score('Read the scan')
  const after = change && (await score(change.label, change))
  for (const [label, s] of [['Read the scan as it is', before], [change?.label ?? '', after]] as [string, ScanScores | undefined][]) {
    if (!s) continue
    console.log(`${label}: ${rangeOf(s.runs.map((r) => ({ part: r.matched, total: r.fields })))} match over ${runs} run(s). From the paper ${range(s.runs.map((r) => r.paper))}, from the model ${range(s.runs.map((r) => r.model))}.`)
  }
  saveScores(change && after ? { scans: before, comparison: { change: change.label, before, after } } : { scans: before })
}

// Run only when this file is the command, not when a test reads it.
if (process.argv[1]?.endsWith('scoreScans.ts')) {
  main().catch((e) => {
    console.error(e)
    process.exit(1)
  })
}
