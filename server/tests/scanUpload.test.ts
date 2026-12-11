// NEW IN WEEK 6. This file did not exist before.
//
// Run with:  npm test
// Attaching a scan to an existing visit: the kind and the data are checked, the visit must exist,
// and a save that fails is a sentence, not a crash.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { attachScan, type ScanUploadDeps } from '../scanUpload.ts'

const deps = (over: Partial<ScanUploadDeps> = {}): ScanUploadDeps & { saved: string[] } => {
  const saved: string[] = []
  return {
    hasForm: (id) => id === 7,
    save: (id, type) => `uploads/${id}.${type === 'application/pdf' ? 'pdf' : 'jpg'}`,
    setFile: (id, file) => { saved.push(`${id}:${file}`) },
    saved,
    ...over,
  }
}

test('a good upload is saved and written on the form', () => {
  const d = deps()
  const result = attachScan(7, { type: 'image/jpeg', data: 'AAAA' }, d)
  assert.equal(result.status, 200)
  assert.deepEqual(result.body, { scan_file: 'uploads/7.jpg' })
  assert.deepEqual(d.saved, ['7:uploads/7.jpg'])
})

test('a bad id, a kind the app does not keep, no data, or an unknown visit is refused before anything is saved', () => {
  const d = deps()
  assert.equal(attachScan(0, { type: 'image/jpeg', data: 'AAAA' }, d).status, 400)
  assert.equal(attachScan(7, { type: 'text/plain', data: 'AAAA' }, d).status, 400)
  assert.equal(attachScan(7, { type: 'image/png' }, d).status, 400)
  assert.equal(attachScan(8, { type: 'image/png', data: 'AAAA' }, d).status, 404)
  assert.deepEqual(d.saved, [])
})

test('a save that fails is a sentence', () => {
  const d = deps({ save: () => { throw new Error('The scan is larger than 20 MB.') } })
  const result = attachScan(7, { type: 'application/pdf', data: 'AAAA' }, d)
  assert.equal(result.status, 400)
  assert.equal((result.body as { error: string }).error, 'The scan is larger than 20 MB.')
})
