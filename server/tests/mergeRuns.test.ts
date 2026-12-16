// NEW IN WEEK 8 (December 16). Rerunning only what a run skipped. The models are stand-ins: no key, no network.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compareRuns, missedForms } from '../../src/features/scores/compareRuns.ts'
import type { JudgeScores, Patient, ScanReading, ScanScores, SummaryScores } from '../../src/lib/types.ts'
import { checkJudgeOnce, readSample } from '../checkJudge.ts'
import { openDatabase } from '../db.ts'
import type { JudgeResult } from '../judge.ts'
import { answerKey } from '../scoreReading.ts'
import { scoreScansOnce } from '../scoreScans.ts'
import { scoreSummariesOnce } from '../scoreSummaries.ts'
import { getGeminiModel } from '../settings.ts'
import { readScores, savedStep5, withFinished, withPrevious } from '../scores.ts'
import type { Result } from '../summarize.ts'

const db = openDatabase(':memory:')
const quiet = () => {}
const wait = async () => {}
const busy: Result = { status: 503, body: { error: 'Google is busy and did not answer after 3 attempts. Wait a minute and try again.' } }
const usage = { inputTokens: 1000, outputTokens: 500, totalTokens: 1500 }
const answered = (p: Patient, change: Partial<ScanReading> = {}): Result => ({ status: 200, body: { reading: { ...answerKey(p, p.intake), no_insurance: p.insurance === null, ...change }, marks: [], usage, seconds: 3, attempts: 1 } })

/** A run where the named patients' calls fail. `asked` collects who was sent. */
async function scan(down: string[], asked: string[], finish?: ScanScores, change?: Partial<ScanReading>) {
  let saved: ScanScores | undefined
  const outcome = await scoreScansOnce('key', db, quiet, {
    read: async (p) => { asked.push(p.fullName); return down.includes(p.fullName) ? busy : answered(p, change) },
    wait, save: (part) => { saved = part.scans }, version: 'unclear', finish,
  })
  return { outcome, saved }
}

test('a rerun sends only the skipped form, and the saved run becomes 12 of 12', async () => {
  const first = (await scan(['Leo Brennan'], [])).saved!
  assert.deepEqual([missedForms(first).count, first.runs[0].fields], [1, 506])
  const asked: string[] = []
  const { saved } = await scan([], asked, first, { city: 'Wrong' })
  assert.deepEqual(asked, ['Leo Brennan'])
  const run = saved!.runs[0]
  assert.deepEqual([run.forms, run.fields, run.matched, run.paper + run.model], [12, 552, 551, 1])
  assert.deepEqual([run.cost.calls, run.cost.failed, run.cost.inputTokens], [13, 1, 12_000]) // every call is counted, the failed one too
  assert.deepEqual(saved!.misses.map((m) => [m.patient, m.field]), [['Leo Brennan', 'city']])
  assert.equal(missedForms(saved!).count, 0) // 13 calls, but nothing missing: no warning
  assert.equal(compareRuns(readScores().course.scans!, saved!)!.boxes, 552)
})

test('a rerun that gets one of two forms leaves only the other one skipped', async () => {
  const first = (await scan(['Leo Brennan', 'Walter Osei'], [])).saved!
  const { saved } = await scan(['Walter Osei'], [], first)
  assert.deepEqual([missedForms(saved!).count, missedForms(saved!).skipped[0].name, saved!.runs[0].forms], [1, 'Walter Osei', 11])
})

test('when the rerun fails too, nothing is saved and the reason comes back', async () => {
  const first = (await scan(['Leo Brennan'], [])).saved!
  const { saved, outcome } = await scan(['Leo Brennan'], [], first)
  assert.equal(saved, undefined)
  assert.match((outcome as { message: string }).message, /Google is busy/)
})

test('a run from another model, or with nothing skipped, is not finished, and no call is made', async () => {
  const first = (await scan(['Leo Brennan'], [])).saved!
  const asked: string[] = []
  assert.match(((await scan([], asked, { ...first, model: 'another-model' })).outcome as { message: string }).message, /Two models cannot be mixed/)
  const full = (await scan([], [])).saved!
  assert.match(((await scan([], asked, full)).outcome as { message: string }).message, /nothing left/)
  assert.deepEqual(asked, [])
})

test('the finished run takes the place of the saved one: same date, no new point on the history line', async () => {
  const older = { ...(await scan([], [])).saved!, at: '2026-12-15T00:00:00.000Z' }
  const first = { ...(await scan(['Leo Brennan'], [])).saved!, at: '2026-12-16T00:00:00.000Z' }
  const file = withPrevious(withPrevious({}, { scans: older }), { scans: first })
  const finished = (await scan([], [], first)).saved!
  const now = withFinished(file, finished)
  assert.equal(now.scans, finished)
  assert.equal(now.byVersion!['Say unclear'], finished)
  assert.equal(now.previousScans, older)
  assert.deepEqual(now.history!.map((p) => p.fields), [552, 552])
})

const yes = { answer: 'yes' as const, reason: 'ok' }
const no = { answer: 'no' as const, reason: 'planted' }
const grade = (supported: typeof yes | typeof no): JudgeResult => ({ ok: true, answers: { supported, complete: supported, no_advice: supported }, usage, seconds: 2 })

test("step 5's summaries: only the skipped one is written and judged, and the grades add up to 12", async () => {
  let saved: SummaryScores | undefined
  const written: string[] = []
  const go = (down: string, finish?: SummaryScores) => scoreSummariesOnce('key', db, quiet, {
    write: async (v) => { written.push(v.patient.fullName); return v.patient.fullName === down ? busy : { status: 200, body: { summary: 'a\nb\nc\nd', usage, seconds: 2 } } },
    judge: async () => grade(yes), wait, save: (part) => { saved = part.summaries }, finish,
  })
  await go('Tom Whitfield')
  assert.equal(saved!.runs[0].summaries, 11)
  written.length = 0
  await go('', saved)
  assert.deepEqual(written, ['Tom Whitfield'])
  assert.deepEqual([saved!.runs[0].summaries, saved!.runs[0].answers.supported.yes, saved!.runs[0].skipped], [12, 12, []])
})

test("step 5 with no run of your own: the course's saved run is finished, and only its skipped summary is sent", async () => {
  const { course } = readScores()
  const start = savedStep5({ course, own: {} }, 'summaries')!
  const before = structuredClone(start)
  const last = before.runs[before.runs.length - 1]
  assert.deepEqual([last.summaries, last.skipped!.map((s) => s.name)], [11, ['Grace Lindqvist']])
  const written: string[] = []
  let saved: SummaryScores | undefined
  // The test names the model this computer uses, because a run is never finished with another one.
  const outcome = await scoreSummariesOnce('key', db, quiet, {
    write: async (v) => { written.push(v.patient.fullName); return { status: 200, body: { summary: 'a\nb\nc\nd', usage, seconds: 2 } } },
    judge: async () => grade(yes), wait, save: (part) => { saved = part.summaries }, finish: { ...start, model: getGeminiModel() },
  })
  assert.equal(outcome.ok, true)
  assert.deepEqual(written, ['Grace Lindqvist'])
  const whole = saved!.runs[saved!.runs.length - 1]
  assert.deepEqual([whole.summaries, whole.answers.supported.yes, whole.answers.complete.yes, whole.answers.no_advice.yes], [12, 7, 11, 12])
  assert.equal(saved!.at, before.at)
  assert.deepEqual(start, before) // the course's numbers are read, never changed
  // Once you have a run, yours is the one a rerun finishes.
  assert.equal(savedStep5({ course, own: { summaries: saved } }, 'summaries'), saved)
})

test("step 5's judge check: only the skipped summaries are judged, even when two share a name", async () => {
  let saved: JudgeScores | undefined
  let calls = 0
  const go = (down: number[], finish?: JudgeScores) => { calls = 0; return checkJudgeOnce('key', db, quiet, {
    judge: async () => (down.includes(++calls) ? { ok: false, error: 'busy' } : grade(no)), wait, save: (part) => { saved = part.judge }, finish,
  }) }
  await go([])
  const full = saved!.runs[0]
  await go([2, 17])
  assert.deepEqual(saved!.runs[0].skipped!.map((s) => s.no), [2, 17])
  await go([], saved)
  assert.equal(calls, 2)
  assert.deepEqual([saved!.runs[0].caught, saved!.runs[0].planted, saved!.runs[0].skipped], [full.caught, full.planted, []])
  assert.equal(readSample().length, 18)
})
