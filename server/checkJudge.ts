// NEW IN WEEK 8. This file did not exist before.
//
// Check the judge: before its scores mean anything, the judge is tested on answers that did not come
// from a model. The sample is server/evaluation/judge-sample.json and it does not change between runs,
// so two runs, or two versions of the judge's prompt, can be compared. It has two parts:
//   - summaries with one mistake put in by hand, so the right answer to one question is known: the check
//   - real summaries, judged and printed, so you can see the judge does not simply say no to everything
// December 15: Week 8 checks the judge with the planted mistakes only. Nobody scores the real summaries
// by hand, so nothing is compared with a person.
//
// Run with:  npm run check-judge
// More runs:  npm run check-judge -- --runs 3
//
// One run is 18 calls and takes about four minutes.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { rangeOf } from '../src/lib/ranges.ts'
import type { JudgeQuestion, JudgeRun, JudgeScores, Patient, Skipped } from '../src/lib/types.ts'
import { openDatabase, recordCall } from './db.ts'
import { formText } from './formText.ts'
import { JUDGE_MODEL, judgeSummary, QUESTIONS, type JudgeResult } from './judge.ts'
import { cannotFinish, finishJudge } from './mergeRuns.ts'
import { addCall, costLine, generate, keyOrExit, noCost, pause, runsAsked, samplePatients, saveScores, runRetry } from './scores.ts'

const NAMES = Object.keys(QUESTIONS) as JudgeQuestion[]

/** One summary of the sample: a real one, or one with a planted mistake. */
export type SampleItem = {
  recordNo: string
  visitDate: string
  summary: string
  planted?: { what: string; question: JudgeQuestion }
  /** December 16: its place in the sample, so a skipped one can be found again. */
  no?: number
}

const sampleFile = join(dirname(fileURLToPath(import.meta.url)), 'evaluation', 'judge-sample.json')

/** The saved sample. */
export function readSample(): SampleItem[] {
  return (JSON.parse(readFileSync(sampleFile, 'utf8')) as SampleItem[]).map((item, i) => ({ ...item, no: i + 1 }))
}

/** The form a sample summary was written from, as the summarizer read it. */
export function sampleForm(item: SampleItem, patients: Patient[]): { name: string; form: string } {
  const patient = patients.find((p) => p.record_no === item.recordNo)
  const visit = patient?.visits.find((v) => v.visit_date === item.visitDate)
  if (!patient || !visit) throw new Error(`The sample names a visit that does not exist: ${item.recordNo}, ${item.visitDate}`)
  return { name: `${patient.fullName}, ${item.visitDate}`, form: formText(patient, visit) }
}

export type CheckDeps = { judge: (form: string, summary: string) => Promise<JudgeResult>; wait: () => Promise<void>; print: (line: string) => void }

/** One run of the judge over the sample: which planted mistakes it caught. */
export async function runCheck(sample: SampleItem[], patients: Patient[], deps: CheckDeps): Promise<{ run: JudgeRun }> {
  const run: JudgeRun = { caught: 0, planted: 0, unusable: 0, cost: noCost() }
  for (const item of sample) {
    const { name, form } = sampleForm(item, patients)
    const judged = await deps.judge(form, item.summary)
    addCall(run.cost, judged.ok ? judged : null)
    if (!judged.ok) {
      ;(run.skipped ??= []).push({ name, why: judged.error, ...(item.no && { no: item.no }) })
      deps.print(`  ${name}  NOT CHECKED: ${judged.error}`)
      await deps.wait()
      continue
    }
    run.unusable += NAMES.filter((q) => judged.answers[q].answer === 'unusable').length
    if (item.planted) {
      const a = judged.answers[item.planted.question]
      const caught = a.answer === 'no'
      run.planted++
      if (caught) run.caught++
      deps.print(`  ${name}  planted: ${item.planted.what}. ${caught ? 'Caught.' : 'MISSED.'} ${a.problem ?? a.reason}`)
    } else {
      deps.print(`  ${name}  ${NAMES.map((q) => `${q} ${judged.answers[q].answer}`).join(', ')}`)
      for (const q of NAMES) {
        const a = judged.answers[q]
        if (a.answer === 'unusable') deps.print(`      unusable, ${q}: ${a.problem}`)
      }
    }
    await deps.wait()
  }
  deps.print(`  Planted mistakes caught: ${run.caught} of ${run.planted}.`)
  deps.print(`  Unusable answers: ${run.unusable}. Cost: ${costLine(run.cost)}.\n`)
  return { run }
}

// ── Week 8, December 15: the same run from the Scores panel's step 5 button ─────────────────────────
type Db = Parameters<typeof recordCall>[0]
export type CheckOnceDeps = Partial<Pick<CheckDeps, 'judge' | 'wait'>> & {
  /** The Scores panel's progress bar, called once a summary judged. */
  progress?: (done: number, total: number, skipped: Skipped[]) => void
  save?: (part: { judge: JudgeScores }) => void
  /** December 16: a saved run that skipped summaries. Only those are judged, and added to it. */
  finish?: JudgeScores
}

/**
 * One run of npm run check-judge for the panel's button: the judge on the saved sample, 18 calls with the saved
 * key, here on the server. Saved like the command; when every call failed, nothing is saved and the plain
 * message comes back. The tests hand it a stand-in judge.
 */
export async function checkJudgeOnce(apiKey: string, db: Db, print: (line: string) => void, deps: CheckOnceDeps = {}): Promise<{ ok: true; judge: JudgeScores } | { ok: false; message: string }> {
  const { finish } = deps
  const left = finish?.runs[finish.runs.length - 1].skipped
  const problem = finish && cannotFinish(left, finish.judge, JUDGE_MODEL)
  if (problem) return { ok: false, message: problem }
  const sample = readSample().filter((item) => !finish || left!.some((s) => s.no === item.no))
  const judgeOne = deps.judge ?? ((form: string, summary: string) => judgeSummary(form, summary, { apiKey, model: JUDGE_MODEL, generate, retry: runRetry(), record: (row) => recordCall(db, row) }))
  let failure = ''
  let done = 0
  const skipped: Skipped[] = []
  print(`Check the judge, ${JUDGE_MODEL}, on ${sample.length} saved summaries, from the Scores panel`)
  const { run } = await runCheck(sample, samplePatients(), {
    judge: async (form, summary) => {
      const j = await judgeOne(form, summary)
      if (!j.ok) {
        failure = j.error
        skipped.push({ name: `Summary ${sample[done].no}`, why: failure })
      }
      deps.progress?.(++done, sample.length, skipped)
      return j
    },
    wait: deps.wait ?? pause, print,
  })
  if (run.cost.calls === run.cost.failed) return { ok: false, message: failure || 'The judge could not be checked.' }
  const judge: JudgeScores = finish ? finishJudge(finish, run) : { at: new Date().toISOString(), judge: JUDGE_MODEL, runs: [run] }
  ;(deps.save ?? saveScores)({ judge })
  return { ok: true, judge }
}
// ── end Week 8, December 15

async function main() {
  const apiKey = keyOrExit()
  const runs = runsAsked()
  const db = openDatabase() // for the AI usage panel only
  const sample = readSample()
  const patients = samplePatients()
  console.log(`Checking the judge, ${JUDGE_MODEL}, on ${sample.length} saved summaries. ${sample.length * runs} calls, about ${Math.ceil((sample.length * runs * 13) / 60)} minutes.\n`)
  const done: JudgeRun[] = []
  for (let i = 1; i <= runs; i++) {
    console.log(`Run ${i} of ${runs}`)
    const result = await runCheck(sample, patients, {
      judge: (form, summary) => judgeSummary(form, summary, { apiKey, model: JUDGE_MODEL, generate, retry: runRetry(), record: (row) => recordCall(db, row) }),
      wait: pause, print: console.log,
    })
    done.push(result.run)
  }
  console.log(`Over ${runs} run(s): planted mistakes caught, ${rangeOf(done.map((r) => ({ part: r.caught, total: r.planted })))}.`)
  saveScores({ judge: { at: new Date().toISOString(), judge: JUDGE_MODEL, runs: done } })
}

// Run only when this file is the command, not when a test reads it.
if (process.argv[1]?.endsWith('checkJudge.ts')) {
  main().catch((e) => {
    console.error(e)
    process.exit(1)
  })
}
