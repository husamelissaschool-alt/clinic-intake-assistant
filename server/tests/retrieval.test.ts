// NEW IN WEEK 6. This file did not exist before.
//
// Run with:  npm test
// The arithmetic of retrieval: cosine similarity on the textbook cases, and the four closest
// passages over a form's queries, each remembering which line of the form found it.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cosine, RULES_SENT, topPassages } from '../retrieval.ts'

const near = (a: number, b: number) => Math.abs(a - b) < 1e-9

// Rule: cosine is 1 for the same direction whatever the length, -1 for the opposite, 0 at a right
// angle, and 0 (not an error) when a vector is all zeros.
test('cosine similarity: same direction 1, opposite -1, right angle 0, length ignored', () => {
  assert.ok(near(cosine([1, 2, 3], [1, 2, 3]), 1))
  assert.ok(near(cosine([1, 2, 3], [2, 4, 6]), 1))
  assert.ok(near(cosine([1, 0], [-1, 0]), -1))
  assert.ok(near(cosine([1, 0], [0, 1]), 0))
  assert.equal(cosine([0, 0], [1, 1]), 0)
})

// Rule: a passage's score is its best similarity over the form's queries; the closest come first;
// at most RULES_SENT are returned; each says which query found it.
test('topPassages returns the closest passages over all the queries, highest first, with who found them', () => {
  const passages = [
    { id: 'a', vector: [1, 0, 0] },
    { id: 'b', vector: [0, 1, 0] },
    { id: 'c', vector: [0.9, 0.1, 0] },
    { id: 'd', vector: [0, 0, 1] },
    { id: 'e', vector: [0, 0.8, 0.2] },
  ]
  const queries = [{ label: 'Warfarin', vector: [1, 0, 0] }, { label: 'Penicillin', vector: [0, 1, 0] }]
  const found = topPassages(queries, passages, 3)
  assert.deepEqual(found.map((f) => f.passage.id), ['a', 'b', 'c'])
  assert.ok(near(found[0].score, 1) && near(found[1].score, 1))
  assert.deepEqual(found[0].foundBy, ['Warfarin'])
  assert.deepEqual(found[1].foundBy, ['Penicillin'])
  assert.deepEqual(found[2].foundBy, ['Warfarin'])
  assert.equal(topPassages(queries, passages).length, Math.min(RULES_SENT, passages.length))
  assert.equal(RULES_SENT, 4)
  assert.deepEqual(topPassages(queries, []), [])
})
