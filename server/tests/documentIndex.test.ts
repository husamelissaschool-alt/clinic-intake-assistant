// NEW IN WEEK 6. This file did not exist before.
//
// Run with:  npm test
// The index, on a database in memory with the stand-in embedder and a temporary folder of
// documents: everything embedded once, nothing re-embedded when nothing changed, a changed passage
// re-embedded and the old one removed, another model's index refused, and a failed run kept honest.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { addPassages, listPassages, openDatabase } from '../db.ts'
import { cannotSearch, INDEX_BATCH, INDEX_MESSAGES, indexDocuments, indexState, stateOf, textHash, type IndexDeps } from '../documentIndex.ts'
import { EMBEDDING_DIMENSIONS, EMBEDDING_MODEL, ProviderError } from '../gemini.ts'
import type { UsageRecord } from '../usage.ts'
import { fakeEmbed, vectorFor } from './rulesFixture.ts'

const POLICY = `# Test policy\n\nAn invented teaching document.\n\n## Missed doses\n\nAsk which doses were missed.\n\n## Interpreters\n\nBook the phone line.\n`
const REFERENCE = `# Test reference\n\n## Blood thinners\n\nTell the nurse after a fall.\n`

/** A folder with the two documents above, deleted after the test. */
function folderWith(files: Record<string, string>): string {
  const folder = mkdtempSync(join(tmpdir(), 'clinic-docs-'))
  for (const [name, text] of Object.entries(files)) writeFileSync(join(folder, name), text)
  return folder
}
const deps = (db: IndexDeps['db'], folder: string, rows: UsageRecord[] = [], embed = fakeEmbed): IndexDeps => ({
  db, apiKey: 'test-key', embed, record: (r) => rows.push(r), folder, sleep: async () => {}, retry: { sleep: async () => {}, random: () => 0 }, now: () => '2026-12-10T10:00:00.000Z',
})

// Rule: a fresh database has the table and no index; the state says so in one sentence that names the fix.
test('a fresh database is not indexed, and the sentence names the fix', () => {
  const db = openDatabase(':memory:')
  assert.deepEqual(listPassages(db), [])
  assert.deepEqual(indexState(db), { indexed: false })
  assert.match(cannotSearch(indexState(db))!, /not indexed yet.*Index documents/)
})

// Rule: the first run embeds every passage once, stores it with the model and size, writes one usage
// row per batch, and the state then names the documents, the count, the model and the time.
test('the first run embeds every passage once and the state describes the index', async () => {
  const db = openDatabase(':memory:')
  const folder = folderWith({ 'a-policy.md': POLICY, 'b-reference.md': REFERENCE })
  try {
    const rows: UsageRecord[] = []
    const report = await indexDocuments(deps(db, folder, rows))
    assert.ok(report.ok)
    assert.equal(report.documents, 2)
    assert.equal(report.passages, 4) // the intro, two sections, one section
    assert.equal(report.embedded, 4)
    assert.equal(report.unchanged, 0)
    assert.equal(report.removed, 0)
    assert.equal(report.batches, 1)
    assert.equal(rows.length, 1)
    assert.equal(rows[0].feature, 'Index documents')
    const stored = listPassages(db)
    assert.equal(stored.length, 4)
    const missed = stored.find((p) => p.section === 'Missed doses')!
    assert.equal(missed.document, 'Test policy')
    assert.deepEqual(missed.vector, vectorFor(missed.text))
    assert.equal(missed.model, EMBEDDING_MODEL)
    assert.equal(missed.dimensions, EMBEDDING_DIMENSIONS)
    assert.equal(missed.textHash, textHash(missed.text))
    const state = indexState(db)
    assert.ok(state.indexed)
    assert.deepEqual(state.documents, [{ document: 'Test policy', passages: 3 }, { document: 'Test reference', passages: 1 }])
    assert.equal(state.model, EMBEDDING_MODEL)
    assert.equal(state.indexedAt, '2026-12-10T10:00:00.000Z')
    assert.equal(state.currentModel, true)
    assert.equal(cannotSearch(state), null)
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})

// Rule: a second run with nothing changed embeds nothing and calls nothing. A changed passage is
// embedded again and its old row removed; a passage that left the documents is removed too.
test('an unchanged passage is not embedded again; a changed one is, and the old row goes', async () => {
  const db = openDatabase(':memory:')
  const folder = folderWith({ 'a-policy.md': POLICY, 'b-reference.md': REFERENCE })
  try {
    await indexDocuments(deps(db, folder))
    const rows: UsageRecord[] = []
    const again = await indexDocuments(deps(db, folder, rows))
    assert.ok(again.ok)
    assert.equal(again.embedded, 0)
    assert.equal(again.unchanged, 4)
    assert.equal(rows.length, 0, 'no call when nothing changed')

    writeFileSync(join(folder, 'a-policy.md'), POLICY.replace('Book the phone line.', 'Book the phone interpreter line.'))
    writeFileSync(join(folder, 'b-reference.md'), '# Test reference\n\n## Blood thinners\n\nTell the nurse after a fall.\n\n## New section\n\nA new rule.\n')
    rmSync(join(folder, 'b-reference.md'))
    const changed = await indexDocuments(deps(db, folder, rows))
    assert.ok(changed.ok)
    assert.equal(changed.embedded, 1, 'only the interpreter passage changed')
    assert.equal(changed.unchanged, 2)
    assert.equal(changed.removed, 2, 'the old interpreter passage and the whole reference')
    assert.equal(rows.length, 1)
    const stored = listPassages(db)
    assert.equal(stored.length, 3)
    assert.ok(stored.some((p) => p.text === 'Book the phone interpreter line.'))
    assert.ok(!stored.some((p) => p.document === 'Test reference'))
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})

// Rule: vectors from another model or size cannot be compared. The state says so, the search is
// refused, and the next run replaces them.
test('an index made by another model is refused and replaced', async () => {
  const db = openDatabase(':memory:')
  addPassages(db, [{ document: 'Old', section: 'S', position: 0, text: 'old text', textHash: textHash('old text'), vector: [1, 2, 3], model: 'some-other-model', dimensions: 3, indexedAt: '2026-01-01T00:00:00.000Z' }])
  const state = indexState(db)
  assert.ok(state.indexed && !state.currentModel)
  assert.match(cannotSearch(state)!, /another model.*Index them again/)
  const folder = folderWith({ 'b-reference.md': REFERENCE })
  try {
    const report = await indexDocuments(deps(db, folder))
    assert.ok(report.ok && report.removed === 1 && report.embedded === 1)
    assert.ok(indexState(db).indexed && cannotSearch(indexState(db)) === null)
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
  // A stored vector of the right model but another size is refused too.
  const sized = stateOf([{ id: 1, document: 'D', section: 'S', position: 0, text: 't', textHash: 'h', vector: [1], model: EMBEDDING_MODEL, dimensions: 1, indexedAt: '2026-01-01T00:00:00.000Z' }])
  assert.ok(sized.indexed && !sized.currentModel)
})

// Rule: a run that fails partway keeps what it finished, says how far it got in a plain sentence,
// and never leaves the index smaller than it was. The failed call still leaves its usage row.
test('a failed run keeps what it finished and says how far it got', async () => {
  const db = openDatabase(':memory:')
  // Enough passages for two batches: INDEX_BATCH + 1 sections.
  const sections = Array.from({ length: INDEX_BATCH + 1 }, (_, i) => `## Section ${i}\n\nRule number ${i}.\n`).join('\n')
  const folder = folderWith({ 'big.md': `# Big\n\n${sections}` })
  try {
    let calls = 0
    const failsSecond: IndexDeps['embed'] = async (k, m, texts, kind, l) => {
      calls++
      if (calls >= 2) throw new ProviderError(503, 'secret overload detail') // every attempt of the second batch fails
      return fakeEmbed(k, m, texts, kind, l)
    }
    const rows: UsageRecord[] = []
    const result = await indexDocuments(deps(db, folder, rows, failsSecond))
    assert.ok(!result.ok)
    assert.equal(result.embedded, INDEX_BATCH)
    assert.equal(result.of, INDEX_BATCH + 1)
    assert.equal(result.error, INDEX_MESSAGES.failed('The model is overloaded right now. Try again in a moment.', INDEX_BATCH, INDEX_BATCH + 1))
    assert.ok(!result.error.includes('secret'))
    assert.equal(listPassages(db).length, INDEX_BATCH, 'the first batch is stored')
    assert.equal(rows.filter((r) => r.outcome === 'provider_error').length, 1)
    // The next run picks up the rest.
    const finished = await indexDocuments(deps(db, folder, rows))
    assert.ok(finished.ok && finished.embedded === 1 && finished.unchanged === INDEX_BATCH)
    assert.equal(listPassages(db).length, INDEX_BATCH + 1)
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})
