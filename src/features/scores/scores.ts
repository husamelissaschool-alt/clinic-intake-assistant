// NEW IN WEEK 8. This file did not exist before.
//
// The browser side of Scores: one request for the saved results. Opening the panel makes no model call.
// The results come from the three commands.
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
