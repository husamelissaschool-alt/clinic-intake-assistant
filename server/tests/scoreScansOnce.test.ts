// NEW IN WEEK 8 (December 14). This file did not exist before.
//
// Run with:  npm test
// The Scores panel's "Run scoring again" button calls scoreScansOnce. No key and no network: the model
// is a stand-in, and the file it would save to is a list in memory.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Patient, ScanReading, Scores } from '../../src/lib/types.ts'
import { openDatabase } from '../db.ts'
import { answerKey } from '../scoreReading.ts'
import { scoreScansOnce } from '../scoreScans.ts'
import type { Result } from '../summarize.ts'
import { ProviderError } from '../gemini.ts'
import { LIMITS } from '../readScan.ts'
import { withRetry } from '../retry.ts'
import { runRetry } from '../scores.ts'

/** A reading with nothing wrong in it: the typed record itself. */
const perfect = (p: Patient): ScanReading => ({ ...answerKey(p, p.intake), no_insurance: p.insurance === null })
const answered = (reading: ScanReading): Result => ({ status: 200, body: { reading, marks: [], usage: { inputTokens: 1200, outputTokens: 800, totalTokens: 2000 }, seconds: 3, attempts: 1 } })
const busy: Result = { status: 503, body: { error: 'Google is busy right now. Wait a minute and try again.' } }
const quiet = { wait: async () => {}, print: () => {} }

test('when every call fails, nothing is saved and the plain message comes back', async () => {
  const saved: unknown[] = []
  const outcome = await scoreScansOnce('key', openDatabase(':memory:'), quiet.print, { read: async () => busy, wait: quiet.wait, save: (p) => saved.push(p) })
  assert.equal(outcome.ok, false)
  if (!outcome.ok) assert.match(outcome.message, /Google is busy/)
  assert.equal(saved.length, 0)
})

test('a run with answers is scored, saved as one run, and handed back; a failed form is left out', async () => {
  const saved: Partial<Scores>[] = []
  let calls = 0
  const read = async (p: Patient) => (++calls === 1 ? busy : answered(perfect(p)))
  const outcome = await scoreScansOnce('key', openDatabase(':memory:'), quiet.print, { read, wait: quiet.wait, save: (p) => saved.push(p) })
  assert.equal(outcome.ok, true)
  assert.equal(saved.length, 1)
  const run = saved[0].scans!.runs
  assert.equal(saved[0].scans!.version, 'Original')
  assert.equal(run.length, 1)
  assert.equal(run[0].forms, 11)
  assert.equal(run[0].matched, run[0].fields)
  assert.equal(run[0].cost.failed, 1)
  assert.equal(run[0].skipped?.length, 1) // December 16: the window names the form and says why
  assert.match(run[0].skipped![0].why, /Google is busy/)
  if (outcome.ok) assert.equal(outcome.scans, saved[0].scans)
})

test('the dropdown\'s pick is the version the run is saved under', async () => {
  const saved: Partial<Scores>[] = []
  const outcome = await scoreScansOnce('key', openDatabase(':memory:'), quiet.print, { read: async (p) => answered(perfect(p)), wait: quiet.wait, save: (p) => saved.push(p), version: 'unclear' })
  assert.equal(outcome.ok, true)
  assert.equal(saved[0].scans!.version, 'Say unclear')
})

test('the progress callback is told after every form, so the panel\'s bar moves one step a form', async () => {
  const steps: [number, number][] = []
  await scoreScansOnce('key', openDatabase(':memory:'), quiet.print, { read: async (p) => answered(perfect(p)), wait: quiet.wait, save: () => {}, progress: (done, total) => steps.push([done, total]) })
  assert.equal(steps.length, 12)
  assert.deepEqual(steps[0], [1, 12])
  assert.deepEqual(steps[11], [12, 12])
})

// December 16: a run waits longer between tries than a button does, so a short busy spell does not cost it a form.
test('when Google is busy, a run waits about 5 seconds and then about 10, and the third try can still work', async () => {
  const waits: number[] = []
  let calls = 0
  const call = async () => {
    if (++calls < 3) throw new ProviderError(503, 'busy')
    return 'read'
  }
  const result = await withRetry(call, LIMITS, { ...runRetry(async (ms) => { waits.push(ms) }), random: () => 0 })
  assert.deepEqual(result, { value: 'read', attempts: 3 })
  assert.deepEqual(waits, [5000, 10000])
})
