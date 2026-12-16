// NEW IN WEEK 8. This file did not exist before.
//
// Score the summaries: write one for each patient with the code behind the Summarize intake button,
// then have a judge answer the rubric about it (judge.ts).
//
// Run with:  npm run score-summaries
// More runs:  npm run score-summaries -- --runs 3
// Earlier visits too:  npm run score-summaries -- --all     25 visits, not 12
//
// One run is 24 calls, 12 to write and 12 to judge, and takes about three minutes. The larger set is
// 25 visits of the same twelve people. It is more forms, not more patients.
import { rangeOf } from '../src/lib/ranges.ts'
import type { JudgeQuestion, SummaryRun, SummaryScores, Tally, Skipped } from '../src/lib/types.ts'
import { openDatabase, recordCall } from './db.ts'
import { formText } from './formText.ts'
import { fourLines, JUDGE_MODEL, judgeSummary, QUESTIONS, type JudgeResult } from './judge.ts'
import { cannotFinish, finishSummaries } from './mergeRuns.ts'
import { addCall, costLine, generate, keyOrExit, noCost, pause, runsAsked, samplePatients, saveScores, runRetry } from './scores.ts'
import { getGeminiModel } from './settings.ts'
import { summarize, type Result, type Visit } from './summarize.ts'

const NAMES = Object.keys(QUESTIONS) as JudgeQuestion[]
const tally = (): Tally => ({ yes: 0, no: 0, unusable: 0 })

/** What a run needs from outside, so the tests can hand it stand-ins for both models. */
export type SummaryDeps = {
  write: (v: Visit) => Promise<Result>
  judge: (form: string, summary: string) => Promise<JudgeResult>
  wait: () => Promise<void>
  print: (line: string) => void
  /** December 15: the Scores panel's progress bar, called once a visit, written and judged or left out. */
  progress?: (done: number, total: number, skipped: Skipped[]) => void
}

/** One run: each visit summarized, counted, judged and printed. A visit whose call failed is named and left out. */
export async function runSummaries(visits: Visit[], deps: SummaryDeps): Promise<SummaryRun> {
  const run: SummaryRun = { summaries: 0, fourLines: 0, answers: { supported: tally(), complete: tally(), no_advice: tally() }, writing: noCost(), judging: noCost() }
  let done = 0
  for (const v of visits) {
    const name = `${v.patient.fullName}, ${v.visit.visit_date}`.padEnd(30)
    const written = await deps.write(v)
    addCall(run.writing, written.status === 200 ? written.body : null)
    if (written.status !== 200) {
      ;(run.skipped ??= []).push({ name: v.patient.fullName, why: String(written.body.error) })
      deps.print(`  ${name} NOT SCORED: ${written.body.error}`)
      deps.progress?.(++done, visits.length, run.skipped)
      await deps.wait()
      continue
    }
    const summary = written.body.summary as string
    const judged = await deps.judge(formText(v.patient, v.visit), summary)
    addCall(run.judging, judged.ok ? judged : null)
    if (!judged.ok) {
      ;(run.skipped ??= []).push({ name: v.patient.fullName, why: judged.error })
      deps.print(`  ${name} NOT SCORED: ${judged.error}`)
    } else {
      run.summaries++
      const four = fourLines(summary)
      if (four) run.fourLines++
      for (const q of NAMES) run.answers[q][judged.answers[q].answer]++
      const not = NAMES.filter((q) => judged.answers[q].answer !== 'yes')
      deps.print(`  ${name} ${not.length === 0 && four ? 'yes to everything' : ''}`.trimEnd())
      if (!four) deps.print('      NO        Four lines: code counted another number')
      for (const q of not) {
        const a = judged.answers[q]
        deps.print(`      ${a.answer.toUpperCase().padEnd(9)} ${QUESTIONS[q]}: ${a.problem ?? a.reason}`)
      }
      // The judge can be wrong, so the text it judged stands under its answer.
      if (not.length > 0 || !four) for (const line of summary.split('\n').filter((l) => l.trim())) deps.print(`          | ${line}`)
    }
    deps.progress?.(++done, visits.length, run.skipped ?? [])
    await deps.wait()
  }
  if (run.summaries < visits.length) deps.print(`  ${run.summaries} of ${visits.length} summaries scored. ${visits.length - run.summaries} left out, because a call failed.`)
  for (const q of NAMES) {
    const t = run.answers[q]
    deps.print(`  ${QUESTIONS[q]}: ${t.yes} yes, ${t.no} no${t.unusable ? `, ${t.unusable} unusable` : ''}`)
  }
  deps.print(`  Has exactly four lines: ${run.fourLines} of ${run.summaries}`)
  deps.print(`  Cost of writing: ${costLine(run.writing)}.`)
  deps.print(`  Cost of judging: ${costLine(run.judging)}.\n`)
  return run
}

// ── Week 8, December 15: the same run from the Scores panel's step 5 button ─────────────────────────
type Db = Parameters<typeof recordCall>[0]
export type SummariesOnceDeps = Partial<Pick<SummaryDeps, 'write' | 'judge' | 'wait' | 'progress'>> & {
  save?: (part: { summaries: SummaryScores }) => void
  /** December 16: a saved run that skipped summaries. Only those are written and judged, and added to it. */
  finish?: SummaryScores
}

/**
 * One run of npm run score-summaries for the panel's button: the twelve intake forms, each written and judged,
 * 24 calls with the saved key, here on the server. Saved like the command; when no summary could be scored,
 * nothing is saved and the call's plain message comes back. The tests hand it stand-ins for both models.
 */
export async function scoreSummariesOnce(apiKey: string, db: Db, print: (line: string) => void, deps: SummariesOnceDeps = {}): Promise<{ ok: true; summaries: SummaryScores } | { ok: false; message: string }> {
  const model = getGeminiModel()
  const record = (row: Parameters<typeof recordCall>[1]) => recordCall(db, row)
  const { finish } = deps
  const left = finish?.runs[finish.runs.length - 1].skipped
  const problem = finish && (cannotFinish(left, finish.model, model) || cannotFinish(left, finish.judge, JUDGE_MODEL))
  if (problem) return { ok: false, message: problem }
  const patients = samplePatients().filter((p) => !finish || left!.some((s) => s.name === p.fullName))
  const visits: Visit[] = patients.map((patient) => ({ patient, visit: patient.intake }))
  const write = deps.write ?? ((v: Visit) => summarize({ formId: v.visit.id }, { findVisit: () => v, apiKey, model, generate, record, retry: runRetry() }))
  const judge = deps.judge ?? ((form: string, summary: string) => judgeSummary(form, summary, { apiKey, model: JUDGE_MODEL, generate, record, retry: runRetry() }))
  let failure = ''
  print(`Write and judge the summaries, ${model} and ${JUDGE_MODEL}, from the Scores panel`)
  const run = await runSummaries(visits, {
    write: async (v) => { const r = await write(v); if (r.status !== 200) failure = String(r.body.error); return r },
    judge: async (form, summary) => { const j = await judge(form, summary); if (!j.ok) failure = j.error; return j },
    wait: deps.wait ?? pause, print, progress: deps.progress,
  })
  if (run.summaries === 0) return { ok: false, message: failure || 'No summary could be scored.' }
  const summaries: SummaryScores = finish ? finishSummaries(finish, run) : { at: new Date().toISOString(), model, judge: JUDGE_MODEL, runs: [run] }
  ;(deps.save ?? saveScores)({ summaries })
  return { ok: true, summaries }
}
// ── end Week 8, December 15

async function main() {
  const apiKey = keyOrExit()
  const runs = runsAsked()
  const model = getGeminiModel()
  const db = openDatabase() // for the AI usage panel only
  const record = (row: Parameters<typeof recordCall>[1]) => recordCall(db, row)
  const all = process.argv.includes('--all')
  const visits: Visit[] = samplePatients().flatMap((patient) => (all ? patient.visits : [patient.intake]).map((visit) => ({ patient, visit })))
  console.log(`Scoring ${visits.length} summaries, written by ${model} and judged by ${JUDGE_MODEL}. ${visits.length * runs * 2} calls, about ${Math.ceil((visits.length * runs * 15) / 60)} minutes.\n`)

  const done: SummaryRun[] = []
  for (let i = 1; i <= runs; i++) {
    console.log(`Run ${i} of ${runs}`)
    done.push(
      await runSummaries(visits, {
        write: (v) => summarize({ formId: v.visit.id }, { findVisit: () => v, apiKey, model, generate, record, retry: runRetry() }),
        judge: (form, summary) => judgeSummary(form, summary, { apiKey, model: JUDGE_MODEL, generate, record, retry: runRetry() }),
        wait: pause, print: console.log,
      }),
    )
  }
  console.log(`Over ${runs} run(s) of ${visits.length} summaries:`)
  for (const q of NAMES) console.log(`  ${QUESTIONS[q]}: yes for ${rangeOf(done.map((r) => ({ part: r.answers[q].yes, total: r.summaries })))}`)
  console.log('These are the judge\'s answers. npm run check-judge shows how far to trust it.')
  saveScores({ summaries: { at: new Date().toISOString(), model, judge: JUDGE_MODEL, runs: done } })
}

// Run only when this file is the command, not when a test reads it.
if (process.argv[1]?.endsWith('scoreSummaries.ts')) {
  main().catch((e) => {
    console.error(e)
    process.exit(1)
  })
}
