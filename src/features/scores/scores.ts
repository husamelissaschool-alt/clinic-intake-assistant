// NEW IN WEEK 8. This file did not exist before.
//
// The browser side of Scores: one request for the saved results. Opening the panel makes no model call.
// The results come from the three commands.
import type { ReadVersionKey } from '../../lib/readVersions'
import type { Scores } from '../../lib/types'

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
/** Asks the server to score the twelve scans once more with your key (12 calls, about two minutes) and returns the saved results. */
export async function runScoring(version: ReadVersionKey = 'original'): Promise<SavedScores> {
  let response: Response
  try {
    response = await fetch('/api/score-scans', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version }) })
  } catch {
    throw new Error('Could not reach the server. Is npm run dev still running?')
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string }
    throw new Error(body.error ?? 'The scoring run failed.')
  }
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
export type Progress = { running: boolean; done: number; total: number; version: string }

export async function loadProgress(): Promise<Progress> {
  const response = await fetch('/api/score-scans/progress')
  if (!response.ok) throw new Error('Could not read the progress.')
  return (await response.json()) as Progress
}
