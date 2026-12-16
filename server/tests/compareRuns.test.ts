// NEW IN WEEK 8 (December 16). A run that skipped a form: named, explained, and never counted as fixed.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { byReason, compareRuns, missedForms, nameList } from '../../src/features/scores/compareRuns.ts'
import type { ScanScores, Skipped } from '../../src/lib/types.ts'
import { readScores } from '../scores.ts'

const busy = 'Google is busy and did not answer after 3 attempts. Wait a minute and try again.'
const cost = (calls: number, failed: number) => ({ calls, failed, inputTokens: 0, outputTokens: 0, seconds: 0 })
const miss = (patient: string, field: string) => ({ patient, field, record: 'a', read: 'b', whose: 'model' as const })
/** Three forms of 46 boxes, less the skipped ones. */
const run = (misses: ReturnType<typeof miss>[], skipped?: Skipped[], forms = 3 - (skipped?.length ?? 0)): ScanScores =>
  ({ at: '', model: 'm', misses, runs: [{ forms, fields: forms * 46, matched: forms * 46 - misses.length, paper: 0, model: misses.length, cost: cost(3, 3 - forms), ...(skipped && { skipped }) }] })

test('a full run missed nothing', () => {
  assert.deepEqual(missedForms(run([])), { count: 0, total: 3, skipped: [], named: true })
})

test("the course's saved run is complete, so it never shows the warning", () => {
  assert.equal(missedForms(readScores().course.scans!).count, 0)
})

test('a skipped form is left out on both sides, so its boxes are not counted as fixed', () => {
  const before = run([miss('Walter', 'notes'), miss('Grace', 'email'), miss('Leo', 'city')])
  const after = run([miss('Grace', 'email'), miss('Leo', 'state')], [{ name: 'Walter', why: busy }])
  const both = compareRuns(before, after)!
  assert.equal(both.forms, 2)
  assert.equal(both.boxes, 92)
  assert.equal(both.before, 90)
  assert.equal(both.after, 90) // the old totals said 135 → 90
  assert.deepEqual(both.fixed.map((m) => m.patient), ['Leo'])
  assert.deepEqual(both.broke.map((m) => m.field), ['state'])
})

test('a run from before the names were kept says how many, and is not compared', () => {
  const old = run([], undefined, 2)
  assert.deepEqual(missedForms(old), { count: 1, total: 3, skipped: [], named: false })
  assert.equal(compareRuns(run([]), old), null)
})

test('skipped forms are gathered under their reason, in plain words', () => {
  const groups = byReason([{ name: 'Walter', why: busy }, { name: 'James', why: busy }, { name: 'Maya', why: 'Timed out.' }])
  assert.deepEqual(groups, [{ why: 'Google is busy and did not answer after 3 attempts.', names: ['Walter', 'James'] }, { why: 'Timed out.', names: ['Maya'] }])
  assert.equal(nameList(['Walter', 'James', 'Maya']), 'Walter, James and Maya')
})
