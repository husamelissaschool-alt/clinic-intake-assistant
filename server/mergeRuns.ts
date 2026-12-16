// NEW IN WEEK 8 (December 16). This file did not exist before. Plain functions: no model, no file.
//
// Finishing a run that skipped something. When Google was busy for one form of twelve, sending all twelve
// again wastes eleven calls. So a rerun sends only the skipped ones, and these functions add the new
// counts to the saved run. Every total is a sum of two measured runs; nothing is estimated.
import type { JudgeQuestion, JudgeRun, JudgeScores, RunCost, ScanRun, ScanScores, Skipped, SummaryRun, SummaryScores, Tally } from '../src/lib/types.ts'

const addCost = (a: RunCost, b: RunCost): RunCost => ({
  calls: a.calls + b.calls, failed: a.failed + b.failed,
  inputTokens: a.inputTokens + b.inputTokens, outputTokens: a.outputTokens + b.outputTokens,
  seconds: Math.round((a.seconds + b.seconds) * 10) / 10,
})
const addTally = (a: Tally, b: Tally): Tally => ({ yes: a.yes + b.yes, no: a.no + b.no, unusable: a.unusable + b.unusable })
/** The last run is the one with the saved skips. The runs before it stay as they were. */
const lastOf = <T>(runs: T[]): T => runs[runs.length - 1]
const withLast = <T>(runs: T[], last: T): T[] => [...runs.slice(0, -1), last]

/** Why a saved run cannot be finished, in plain words, or '' when it can. One run must come from one model. */
export function cannotFinish(skipped: Skipped[] | undefined, savedModel: string, modelNow: string): string {
  if (!skipped?.length) return 'This run has nothing left to send again. Press Run for a new full run.'
  if (savedModel !== modelNow) return `This run used ${savedModel}, and the app now uses ${modelNow}. Two models cannot be mixed in one run. Press Run for a new full run.`
  return ''
}

/** The saved scan run with the rerun's forms added. `skipped` is now what the rerun could not read either. */
export function finishScans(saved: ScanScores, run: ScanRun, misses: ScanScores['misses']): ScanScores {
  const old = lastOf(saved.runs)
  const whole: ScanRun = {
    forms: old.forms + run.forms, fields: old.fields + run.fields, matched: old.matched + run.matched,
    paper: old.paper + run.paper, model: old.model + run.model, cost: addCost(old.cost, run.cost), skipped: run.skipped ?? [],
  }
  return { ...saved, runs: withLast(saved.runs, whole), misses: [...saved.misses, ...misses] }
}

/** The same for step 5's summaries. */
export function finishSummaries(saved: SummaryScores, run: SummaryRun): SummaryScores {
  const old = lastOf(saved.runs)
  const both = (q: JudgeQuestion) => addTally(old.answers[q], run.answers[q])
  const whole: SummaryRun = {
    summaries: old.summaries + run.summaries, fourLines: old.fourLines + run.fourLines,
    answers: { supported: both('supported'), complete: both('complete'), no_advice: both('no_advice') },
    writing: addCost(old.writing, run.writing), judging: addCost(old.judging, run.judging), skipped: run.skipped ?? [],
  }
  return { ...saved, runs: withLast(saved.runs, whole) }
}

/** The same for the check of the judge. */
export function finishJudge(saved: JudgeScores, run: JudgeRun): JudgeScores {
  const old = lastOf(saved.runs)
  const whole: JudgeRun = {
    caught: old.caught + run.caught, planted: old.planted + run.planted, unusable: old.unusable + run.unusable,
    cost: addCost(old.cost, run.cost), skipped: run.skipped ?? [],
  }
  return { ...saved, runs: withLast(saved.runs, whole) }
}
