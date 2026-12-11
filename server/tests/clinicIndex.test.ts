// NEW IN WEEK 6. This file did not exist before.
//
// Run with:  npm test
// The index file: written and read back, a missing or unreadable file refused with the sentence
// that names the fix, another model's file refused, and the running server seeing a new file.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { INDEX_MESSAGES, INDEX_PATH, indexReader, loadIndex, writeIndex, type IndexFile } from '../clinicIndex.ts'
import { EMBEDDING_DIMENSIONS, EMBEDDING_MODEL } from '../gemini.ts'
import { vectorFor } from './rulesFixture.ts'

const good = (): IndexFile => ({
  model: EMBEDDING_MODEL, dimensions: EMBEDDING_DIMENSIONS, indexedAt: '2026-12-10T10:00:00.000Z',
  passages: [
    { document: 'Policy', section: 'Missed doses', text: 'Ask which doses were missed.', vector: vectorFor('Ask which doses were missed.') },
    { document: 'Reference', section: 'Blood thinners', text: 'Tell the nurse after a fall.', vector: vectorFor('Tell the nurse after a fall.') },
  ],
})

test('the index file is written rounded and read back; missing, unreadable and other-model files are refused', () => {
  const folder = mkdtempSync(join(tmpdir(), 'clinic-index-'))
  const path = join(folder, 'clinic-index.json')
  try {
    assert.deepEqual(loadIndex(path), { ok: false, error: INDEX_MESSAGES.missing })
    writeIndex(good(), path)
    const loaded = loadIndex(path)
    assert.ok(loaded.ok)
    assert.equal(loaded.index.passages.length, 2)
    assert.equal(loaded.index.passages[0].section, 'Missed doses')
    assert.equal(loaded.index.passages[0].vector.length, EMBEDDING_DIMENSIONS)
    const exact = good().passages[0].vector[0]
    assert.ok(Math.abs(loaded.index.passages[0].vector[0] - exact) < 1e-5, 'rounded to five decimals')

    writeFileSync(path, '{ not json')
    assert.deepEqual(loadIndex(path), { ok: false, error: INDEX_MESSAGES.unreadable })
    writeFileSync(path, JSON.stringify({ ...good(), model: 'some-other-model' }))
    assert.deepEqual(loadIndex(path), { ok: false, error: INDEX_MESSAGES.otherModel })
    writeFileSync(path, JSON.stringify({ ...good(), dimensions: 3 }))
    assert.deepEqual(loadIndex(path), { ok: false, error: INDEX_MESSAGES.otherModel })
    writeFileSync(path, JSON.stringify({ ...good(), passages: [] }))
    assert.deepEqual(loadIndex(path), { ok: false, error: INDEX_MESSAGES.unreadable })
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})

// Rule: the server reads the file once and again when it changes, so a fresh index needs no restart.
test('indexReader reads again only when the file changed', () => {
  const folder = mkdtempSync(join(tmpdir(), 'clinic-index-'))
  const path = join(folder, 'clinic-index.json')
  try {
    const read = indexReader(path)
    assert.equal(read().ok, false)
    writeIndex(good(), path)
    const first = read()
    assert.ok(first.ok && first.index.passages.length === 2)
    assert.equal(read(), first, 'the same object while the file is unchanged')
    const changed = good()
    changed.passages.pop()
    writeIndex(changed, path)
    const later = new Date(Date.now() + 5000)
    utimesSync(path, later, later)
    const second = read()
    assert.ok(second.ok && second.index.passages.length === 1)
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})

// Rule: the index that ships with the app, if present, is readable and made by the current model.
test('the committed index file, when present, loads for the current model', () => {
  const loaded = loadIndex(INDEX_PATH)
  if (!loaded.ok) {
    assert.equal(loaded.error, INDEX_MESSAGES.missing, 'a committed file must be readable and current')
    return
  }
  assert.ok(loaded.index.passages.length >= 20)
  assert.ok(loaded.index.passages.every((p) => p.document && p.section && p.text))
})
