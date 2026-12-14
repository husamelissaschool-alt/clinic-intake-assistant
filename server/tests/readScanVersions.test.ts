// NEW IN WEEK 8 (December 14). This file did not exist before.
//
// Run with:  npm test
// The three versions of the Read the scan instructions behind the Scores panel's dropdown. No key
// and no network. A wrong example in a prompt teaches the model the wrong thing, so the example is
// checked the way a reading is.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { READ_VERSIONS, isReadVersionKey, readVersionName } from '../../src/lib/readVersions.ts'
import type { Scores, ScanScores } from '../../src/lib/types.ts'
import type { InputPart } from '../gemini.ts'
import { readScan, readScanPrompt, startsLike, type Deps } from '../readScan.ts'
import { checkReading, parseReading } from '../readScanChecks.ts'
import { promptFile, readVersion } from '../readScanVersions.ts'
import { runPoint, withPrevious } from '../scores.ts'

const original = readScanPrompt()
/** Line endings differ between a Windows and a Unix checkout; the words are what matter. */
const lines = (text: string) => text.replaceAll('\r\n', '\n')

test('the three versions are the original instructions plus one addition each', () => {
  assert.deepEqual(READ_VERSIONS.map((v) => v.key), ['original', 'example', 'unclear'])
  for (const v of READ_VERSIONS) assert.ok(v.about.length > 20 && v.about.endsWith('.'), `${v.name} has a plain description for the panel`)
  assert.equal(readVersion('original').prompt, original)
  for (const key of ['example', 'unclear'] as const) {
    const v = readVersion(key)
    assert.ok(lines(v.prompt).startsWith(lines(original)), `${key} keeps the original text`)
    assert.ok(v.prompt.length > original.length + 100, `${key} adds to it`)
  }
  assert.match(readVersion('unclear').prompt, /write unclear/)
  assert.equal(readVersion('unclear').before.length, 0)
})

test('the example is a reading that passes every check, and its picture is a JPEG sent before the scan', () => {
  const text = readFileSync(promptFile('example'), 'utf8')
  const asRead = parseReading(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))
  assert.ok(asRead, 'the example fits the schema, fixed choices included')
  const { reading, marks } = checkReading(asRead)
  assert.deepEqual(marks, [])
  assert.equal(reading.last_name, 'Haddad')
  assert.equal(reading.date_of_birth, '1990-07-11')
  assert.equal(reading.blood_thinner, 'No')
  assert.equal(reading.pain_score, 5)
  assert.equal(reading.signed_at, '10:58')
  const { before } = readVersion('example')
  assert.equal(before.length, 2)
  assert.equal(before[1].type, 'image')
  assert.ok(before[1].type === 'image' && startsLike('image/jpeg', before[1].data))
})

test('a version changes what the model is sent, and no version sends what the nurse\'s button sends', async () => {
  const systems: string[] = []
  const sent: InputPart[][] = []
  const deps: Deps = {
    apiKey: 'key', model: 'test-model', record: () => {}, retry: { sleep: async () => {}, random: () => 0 },
    generate: async (_k, _m, system, input) => {
      systems.push(system)
      sent.push(input)
      return { text: '{}', usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 } }
    },
  }
  const scan = { type: 'image/jpeg', data: Buffer.from('\xff\xd8\xff and the rest', 'latin1').toString('base64') }
  await readScan(scan, deps)
  const example = readVersion('example')
  await readScan(scan, { ...deps, version: example })
  assert.equal(systems[0], original)
  assert.equal(sent[0].length, 2)
  assert.equal(systems[1], example.prompt)
  assert.equal(sent[1].length, 4)
  assert.deepEqual(sent[1].slice(2), sent[0])
})

test('the route accepts only the three keys, and a run without a version is shown as the original', () => {
  assert.ok(isReadVersionKey('unclear'))
  assert.equal(isReadVersionKey('bogus'), false)
  assert.equal(isReadVersionKey(undefined), false)
  assert.equal(readVersionName(undefined), 'Original')
  assert.equal(readVersionName('Say unclear'), 'Say unclear')
})

test('saving a new scan run keeps the one before it as the previous run', () => {
  const run = (version?: string): ScanScores => ({ at: 't', model: 'm', runs: [], misses: [], version })
  const old: Scores = { scans: run(), judge: undefined }
  const saved = withPrevious(old, { scans: run('Say unclear') })
  assert.equal(saved.previousScans, old.scans)
  assert.equal(saved.scans?.version, 'Say unclear')
  assert.equal(withPrevious({}, { scans: run() }).previousScans, undefined)
  assert.equal(withPrevious(old, { summaries: undefined }).previousScans, undefined)
})

test('every saved scan run becomes one point on the history line, in order', () => {
  const run = (version: string | undefined, matched: number): ScanScores => ({ at: version ?? 'o', model: 'm', runs: [{ forms: 12, fields: 552, matched, paper: 0, model: 0, cost: { calls: 12, failed: 0, inputTokens: 0, outputTokens: 0, seconds: 0 } }], misses: [], version })
  const first = withPrevious({}, { scans: run(undefined, 530) })
  assert.deepEqual(first.history?.map((p) => [p.version, p.matched]), [[undefined, 530]])
  const second = withPrevious(first, { scans: run('Say unclear', 531) })
  assert.deepEqual(second.history?.map((p) => [p.version, p.matched]), [[undefined, 530], ['Say unclear', 531]])
  // A file saved before the line existed: its two runs become the first two points.
  const older: Scores = { previousScans: run(undefined, 529), scans: run('With an example form', 533) }
  const seeded = withPrevious(older, { scans: run('Say unclear', 531) })
  assert.deepEqual(seeded.history?.map((p) => p.matched), [529, 533, 531])
  assert.equal(withPrevious(second, { judge: undefined }).history?.length, 2)
  // The last full run under each version's name, for Before and after.
  assert.deepEqual(Object.keys(second.byVersion ?? {}), ['Original', 'Say unclear'])
  assert.equal(seeded.byVersion?.['With an example form']?.runs[0].matched, 533)
  assert.equal(withPrevious(second, { scans: run(undefined, 535) }).byVersion?.Original.runs[0].matched, 535)
  assert.equal(runPoint(run('x', 540)).fields, 552)
})
