// NEW IN WEEK 8. This file did not exist before.
//
// Check the judge: before its scores mean anything, the judge is compared with answers that did not
// come from a model. The sample is server/evaluation/judge-sample.json and it does not change between
// runs, so two runs, or two versions of the judge's prompt, can be compared. It has two parts:
//   - real summaries, with the answers of a person who read each one beside its form
//   - summaries with one mistake put in by hand, so the right answer to one question is known
//
// Run with:  npm run check-judge
// More runs:  npm run check-judge -- --runs 3
//
// One run is 18 calls and takes about four minutes.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { rangeOf } from '../src/lib/ranges.ts'
import type { JudgeQuestion, JudgeRun, JudgeScores, Patient } from '../src/lib/types.ts'
import { openDatabase, recordCall } from './db.ts'
import { formText } from './formText.ts'
import { JUDGE_MODEL, judgeSummary, QUESTIONS, type JudgeResult } from './judge.ts'
import { addCall, costLine, generate, keyOrExit, noCost, pause, runsAsked, samplePatients, saveScores } from './scores.ts'

const NAMES = Object.keys(QUESTIONS) as JudgeQuestion[]

/** One summary of the sample. It has either a planted mistake or a person's answers; `person` is null until somebody has read it. */
export type SampleItem = {
  recordNo: string
  visitDate: string
  summary: string
  planted?: { what: string; question: JudgeQuestion }
  person?: Record<JudgeQuestion, 'yes' | 'no'> | null
}

const sampleFile = join(dirname(fileURLToPath(import.meta.url)), 'evaluation', 'judge-sample.json')

/** The saved sample. */
export function readSample(): SampleItem[] {
  return JSON.parse(readFileSync(sampleFile, 'utf8')) as SampleItem[]
}

/** The form a sample summary was written from, as the summarizer read it. */
export function sampleForm(item: SampleItem, patients: Patient[]): { name: string; form: string } {
  const patient = patients.find((p) => p.record_no === item.recordNo)
  const visit = patient?.visits.find((v) => v.visit_date === item.visitDate)
  if (!patient || !visit) throw new Error(`The sample names a visit that does not exist: ${item.recordNo}, ${item.visitDate}`)
  return { name: `${patient.fullName}, ${item.visitDate}`, form: formText(patient, visit) }
}

export type CheckDeps = { judge: (form: string, summary: string) => Promise<JudgeResult>; wait: () => Promise<void>; print: (line: string) => void }

/** One run of the judge over the sample: which planted mistakes it caught, and where it and the person disagree. */
export async function runCheck(sample: SampleItem[], patients: Patient[], deps: CheckDeps): Promise<{ run: JudgeRun; disagreements: JudgeScores['disagreements'] }> {
  const run: JudgeRun = { caught: 0, planted: 0, same: 0, compared: 0, unusable: 0, cost: noCost() }
  const disagreements: JudgeScores['disagreements'] = []
  for (const item of sample) {
    const { name, form } = sampleForm(item, patients)
    const judged = await deps.judge(form, item.summary)
    addCall(run.cost, judged.ok ? judged : null)
    if (!judged.ok) {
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
        if (a.answer === 'unusable' || !item.person) continue
        run.compared++
        if (a.answer === item.person[q]) run.same++
        else {
          disagreements.push({ patient: name, question: q, judge: a.answer, person: item.person[q], reason: a.reason })
          deps.print(`      DISAGREE on "${QUESTIONS[q]}": the judge says ${a.answer}, the person says ${item.person[q]}. ${a.reason}`)
        }
      }
    }
    await deps.wait()
  }
  deps.print(`  Planted mistakes caught: ${run.caught} of ${run.planted}.`)
  deps.print(run.compared > 0 ? `  Same answer as the person: ${run.same} of ${run.compared}.` : '  Not yet checked against a person: nobody has scored the real summaries.')
  deps.print(`  Unusable answers: ${run.unusable}. Cost: ${costLine(run.cost)}.\n`)
  return { run, disagreements }
}

async function main() {
  const apiKey = keyOrExit()
  const runs = runsAsked()
  const db = openDatabase() // for the AI usage panel only
  const sample = readSample()
  const patients = samplePatients()
  console.log(`Checking the judge, ${JUDGE_MODEL}, on ${sample.length} saved summaries. ${sample.length * runs} calls, about ${Math.ceil((sample.length * runs * 13) / 60)} minutes.\n`)
  const done: JudgeRun[] = []
  let disagreements: JudgeScores['disagreements'] = []
  for (let i = 1; i <= runs; i++) {
    console.log(`Run ${i} of ${runs}`)
    const result = await runCheck(sample, patients, {
      judge: (form, summary) => judgeSummary(form, summary, { apiKey, model: JUDGE_MODEL, generate, record: (row) => recordCall(db, row) }),
      wait: pause, print: console.log,
    })
    done.push(result.run)
    disagreements = result.disagreements
  }
  console.log(`Over ${runs} run(s): planted mistakes caught, ${rangeOf(done.map((r) => ({ part: r.caught, total: r.planted })))}.`)
  saveScores({ judge: { at: new Date().toISOString(), judge: JUDGE_MODEL, runs: done, disagreements } })
}

// Run only when this file is the command, not when a test reads it.
if (process.argv[1]?.endsWith('checkJudge.ts')) {
  main().catch((e) => {
    console.error(e)
    process.exit(1)
  })
}
