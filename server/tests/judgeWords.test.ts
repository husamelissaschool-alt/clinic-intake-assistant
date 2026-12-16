// NEW IN WEEK 8 (December 16). The plain words beside step 5's scores match the run's numbers.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gradeWords, trustWords } from '../../src/features/scores/judgeWords.ts'
import type { SummaryRun } from '../../src/lib/types.ts'

const cost = { calls: 12, failed: 0, inputTokens: 0, outputTokens: 0, seconds: 0 }
const run = (summaries: number, supported: [number, number, number], complete: [number, number, number]): SummaryRun => {
  const t = ([yes, no, unusable]: [number, number, number]) => ({ yes, no, unusable })
  return { summaries, fourLines: summaries, answers: { supported: t(supported), complete: t(complete), no_advice: t([summaries, 0, 0]) }, writing: cost, judging: cost }
}

test('each grade says what the number means, and an answer we could not use is not counted as a no', () => {
  const [supported, complete, advice] = gradeWords(run(11, [6, 5, 0], [10, 1, 0]))
  assert.equal(supported.value, '6 of 11')
  assert.equal(supported.means, "6 of 11 summaries said only what the form says. The other 5 added something the form doesn't say, or got a detail wrong.")
  assert.equal(complete.means, '10 of 11 summaries had all of them. The other one left at least one out.')
  assert.equal(advice.means, 'All 11 summaries had none of these.')
  const [mixed, blank] = gradeWords(run(12, [8, 3, 1], [11, 0, 1]))
  assert.equal(mixed.means, "8 of 12 summaries said only what the form says. 3 added something the form doesn't say, or got a detail wrong. For 1, the judge gave no answer we could use.")
  assert.equal(blank.means, '11 of 12 summaries had all of them. For 1, the judge gave no answer we could use.')
})

test('the judge is called trusted only when it caught every planted mistake', () => {
  assert.match(trustWords({ caught: 6, planted: 6, unusable: 0, cost }).means, /all 6 planted mistakes, so we can trust/)
  assert.match(trustWords({ caught: 4, planted: 6, unusable: 0, cost }).means, /4 of the 6 planted mistakes and missed 2, so be careful/)
})
