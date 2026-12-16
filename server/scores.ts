// NEW IN WEEK 8. This file did not exist before.
//
// What the three scoring commands share: the twelve sample patients, the pause between calls, the
// cost of a run, and the two files the Scores panel reads.
//   server/evaluation/course-scores.json   the course's numbers, in the repository, so that a student
//                                          sees real results before making a call
//   server/data/scores.json                your own last results, on your computer only
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { toPatients } from '../src/lib/format.ts'
import { readVersionName } from '../src/lib/readVersions.ts'
import type { Patient, RunCost, Scores, RunPoint, ScanScores } from '../src/lib/types.ts'
import type { CallLimits } from './callModel.ts'
import { listPatients, openDatabase } from './db.ts'
import { generateText, type ModelInput } from './gemini.ts'
import type { RetryDeps } from './retry.ts'
import { getGeminiKey } from './settings.ts'

const here = dirname(fileURLToPath(import.meta.url))
const COURSE_FILE = join(here, 'evaluation', 'course-scores.json')
const OWN_FILE = join(here, 'data', 'scores.json')

/**
 * The twelve sample patients, from a fresh copy that lives in memory. An answer key must not move:
 * if you edited a patient in the app, your database no longer says what the scan says.
 */
export function samplePatients(): Patient[] {
  return toPatients(listPatients(openDatabase(':memory:')))
}

/** The free tier allows a few calls a minute, so every command waits between calls. */
export const pause = () => new Promise<void>((done) => setTimeout(done, 4000))

/**
 * December 16: longer waits between tries, for scoring runs only. A button waits 1 second and then 2, because
 * a nurse is watching it (Week 3, retry.ts). When Google is busy that is often too short, and a run that loses a
 * form is not a full run. Nobody is watching a run form by form, so it waits five times as long: about 5 seconds,
 * then about 10. The number of tries stays 3, and the features and their limits are unchanged.
 */
export const RUN_WAITS = 5
export const runRetry = (sleep: (ms: number) => Promise<void> = (ms) => new Promise((done) => setTimeout(done, ms))): RetryDeps => ({ sleep: (ms) => sleep(ms * RUN_WAITS) })

/** The real model call, the same one index.ts gives to the buttons. */
export function generate<Input extends ModelInput>(apiKey: string, model: string, system: string, input: Input, limits: CallLimits) {
  return generateText({
    apiKey, model, system, input, maxOutputTokens: limits.maxOutputTokens, timeoutMs: limits.timeoutMs,
    thinkingLevel: limits.thinkingLevel, responseSchema: limits.responseSchema,
  })
}

/** The saved key, or a plain message and the end of the command. */
export function keyOrExit(): string {
  const key = getGeminiKey()
  if (key) return key
  console.error('No Gemini key is saved. Open the app, add one in Settings, and run this again.')
  process.exit(1)
}

/** The word after an option on the command line: option('--runs') of "--runs 3" is "3". */
export function option(name: string): string | undefined {
  const at = process.argv.indexOf(name)
  return at === -1 ? undefined : process.argv[at + 1]
}

/** How many runs were asked for: 1 unless --runs says otherwise, and never more than 5. */
export function runsAsked(): number {
  const asked = Number(option('--runs') ?? 1)
  return Number.isInteger(asked) ? Math.min(Math.max(asked, 1), 5) : 1
}

export const noCost = (): RunCost => ({ calls: 0, failed: 0, inputTokens: 0, outputTokens: 0, seconds: 0 })

/** Adds one call to a run's cost. A failed call has no token counts, so it only adds to `failed`. */
export function addCall(cost: RunCost, answer: { usage?: unknown; seconds?: unknown } | null): void {
  cost.calls++
  if (!answer) {
    cost.failed++
    return
  }
  const usage = answer.usage as { inputTokens: number; outputTokens: number }
  cost.inputTokens += usage.inputTokens
  cost.outputTokens += usage.outputTokens
  cost.seconds = Math.round((cost.seconds + (answer.seconds as number)) * 10) / 10
}

/** "12 calls, 0 failed, 14,455 tokens in, 9,481 out, 50.5 seconds of answering" */
export function costLine(c: RunCost): string {
  const n = (v: number) => v.toLocaleString('en-US')
  return `${c.calls} calls, ${c.failed} failed, ${n(c.inputTokens)} tokens in, ${n(c.outputTokens)} out, ${c.seconds} seconds of answering`
}

function readFile(file: string): Scores {
  if (!existsSync(file)) return {}
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as Scores
  } catch {
    return {} // a damaged file is the same as no results; the next run writes it again
  }
}

/** What the Scores panel shows: the course's numbers, and your own. */
export function readScores(): { course: Scores; own: Scores } {
  return { course: readFile(COURSE_FILE), own: readFile(OWN_FILE) }
}

/**
 * December 14: when a new scan run replaces a saved one, the saved one moves to `previousScans`, so
 * the panel can show this run beside the one before it, whichever way each was run.
 */
export function withPrevious(old: Scores, part: Partial<Scores>): Scores {
  if (!part.scans) return { ...old, ...part }
  const previous = old.scans && !part.previousScans ? { previousScans: old.scans } : {}
  // The history line: every saved run as one point. A file from before the line gets its two saved runs as the first points.
  const earlier = [old.previousScans, old.scans].filter((s): s is ScanScores => !!s)
  const before = old.history ?? earlier.map(runPoint)
  // The last full run under each version's name, so Before and after can compare any two, however many runs come between.
  const byVersion = { ...(old.byVersion ?? Object.fromEntries(earlier.map((s) => [readVersionName(s.version), s]))), [readVersionName(part.scans.version)]: part.scans }
  return { ...old, ...previous, history: [...before, runPoint(part.scans)].slice(-40), byVersion, ...part }
}

/**
 * December 16: the step 5 run a rerun finishes: yours, or the course's when you have none, the same one the window
 * shows. The finished run is saved as your own, on this computer. The course's file never changes.
 */
export function savedStep5<K extends 'summaries' | 'judge'>({ course, own }: { course: Scores; own: Scores }, kind: K): Scores[K] {
  return own[kind] ?? course[kind]
}

/** December 16: your last saved scan run under one version's name. */
export function savedScans(own: Scores, version: string): ScanScores | undefined {
  return own.byVersion?.[version] ?? [own.scans, own.previousScans].find((s) => s && readVersionName(s.version) === version)
}

/**
 * December 16: a finished run takes the place of the saved one it completes, everywhere that one is kept. It is the
 * same run, so it keeps its date, adds no point to the history line and pushes no other run out.
 */
export function withFinished(old: Scores, scans: ScanScores): Scores {
  const name = readVersionName(scans.version)
  const same = (s: { at: string; version?: string }) => s.at === scans.at && readVersionName(s.version) === name
  const swap = (s?: ScanScores) => (s && same(s) ? scans : s)
  return {
    ...old,
    ...(old.scans && { scans: swap(old.scans) }),
    ...(old.previousScans && { previousScans: swap(old.previousScans) }),
    ...(old.byVersion && { byVersion: Object.fromEntries(Object.entries(old.byVersion).map(([k, s]) => [k, swap(s)!])) }),
    ...(old.history && { history: old.history.map((p) => (same(p) ? runPoint(scans) : p)) }),
  }
}

/** One run as a point on the history line: the run the headline shows (the last with the full total), its date and instructions. */
export function runPoint(s: ScanScores): RunPoint {
  const run = s.runs.reduce((best, r) => (r.fields >= best.fields ? r : best), s.runs[0])
  return { at: s.at, version: s.version, matched: run?.matched ?? 0, fields: run?.fields ?? 0 }
}

/** Saves one part of your own results and leaves the other parts as they were. */
export function saveScores(part: Partial<Scores>): void {
  write(withPrevious(readFile(OWN_FILE), part))
}

/** December 16: saves a scan run that a rerun finished, in the place of the run it completes. */
export function saveFinished(scans: ScanScores): void {
  write(withFinished(readFile(OWN_FILE), scans))
}

function write(scores: Scores): void {
  mkdirSync(dirname(OWN_FILE), { recursive: true })
  writeFileSync(OWN_FILE, `${JSON.stringify(scores, null, 2)}\n`)
  console.log('\nSaved on this computer. Open Scores in the app to see it.')
}
