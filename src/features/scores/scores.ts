// NEW IN WEEK 8. This file did not exist before.
//
// The browser side of Scores: one request for the saved results. Opening the panel makes no model call.
// The results come from the three commands, or since December 14 and 15 the same runs from the panel's buttons.
import type { ReadVersionKey } from '../../lib/readVersions'
import type { Scores, Skipped } from '../../lib/types'
import { runFailure } from './runFailure'

/** The course's numbers, which came with the app, and your own, from the last commands you ran. */
export type SavedScores = { course: Scores; own: Scores }

/** Asks the server for the saved results. */
export async function loadScores(): Promise<SavedScores> {
  let response: Response
  try {
    response = await fetch('/api/scores')
  } catch {
    throw new Error('Could not reach the server. Is npm run dev still running?')
  }
  if (!response.ok) throw new Error('Could not load the scores.')
  return (await response.json()) as SavedScores
}

// ── Week 8, December 14 ── the "Run scoring again" button.
/**
 * Asks the server to score the twelve scans once more with your key (12 calls, about two minutes) and returns the saved results.
 * `skippedOnly` (December 16): only the forms the saved run skipped are sent, and added to that run.
 */
export async function runScoring(version: ReadVersionKey = 'original', skippedOnly = false): Promise<SavedScores> {
  let response: Response
  try {
    response = await fetch('/api/score-scans', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version, skippedOnly }) })
  } catch {
    throw new Error('Could not reach the server. Is npm run dev still running?')
  }
  if (!response.ok) throw new Error(runFailure(await response.text().catch(() => '')))
  return (await response.json()) as SavedScores
}
// ── end Week 8, December 14

/** One version of the reading instructions with its text, from GET /api/read-versions. */
export type VersionText = { key: ReadVersionKey; name: string; about: string; prompt: string }

/** The three versions and their prompt text, for the Change the prompt step. */
export async function loadVersions(): Promise<VersionText[]> {
  const response = await fetch('/api/read-versions')
  if (!response.ok) throw new Error('Could not load the instructions.')
  return (await response.json()) as VersionText[]
}

/** Where a scoring run stands, from GET /api/score-scans/progress: the form being read, out of twelve. */
export type Progress = { running: boolean; done: number; total: number; version: string; kind?: RunKind; skipped?: Skipped[] }

// ── Week 8, December 15 ── step 5's two buttons.
/** The panel's three runs: the scans (steps 2 and 3), and step 5's summaries and judge check. One at a time. */
export type RunKind = 'scans' | 'summaries' | 'judge'
export type JudgeRunKind = Exclude<RunKind, 'scans'>

/**
 * Asks the server to run one of step 5's commands with your key and returns the saved results: 'summaries' is
 * npm run score-summaries (24 calls, about three minutes), 'judge' is npm run check-judge (18 calls, about four).
 */
export async function runJudgeStep(kind: JudgeRunKind, skippedOnly = false): Promise<SavedScores> {
  let response: Response
  try {
    response = await fetch(kind === 'summaries' ? '/api/score-summaries' : '/api/check-judge', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ skippedOnly }) })
  } catch {
    throw new Error('Could not reach the server. Is npm run dev still running?')
  }
  if (!response.ok) throw new Error(runFailure(await response.text().catch(() => '')))
  return (await response.json()) as SavedScores
}
// ── end Week 8, December 15

export async function loadProgress(): Promise<Progress> {
  const response = await fetch('/api/score-scans/progress')
  if (!response.ok) throw new Error('Could not read the progress.')
  return (await response.json()) as Progress
}
