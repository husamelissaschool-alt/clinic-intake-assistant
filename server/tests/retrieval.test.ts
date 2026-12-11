// NEW IN WEEK 6. This file did not exist before.
//
// Run with:  npm test
// The ranking in plain code: cosine similarity, the closest few above the minimum, and the merge
// over a form's several queries. No model and no network: the vectors are typed in by hand.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cosine, merge, rank, select } from '../retrieval.ts'

// Rule: cosine similarity is 1 for the same direction, -1 for the opposite, 0 at a right angle,
// and does not care about length.
test('cosine similarity: same direction 1, opposite -1, right angle 0, length ignored', () => {
  assert.equal(cosine([1, 2, 3], [1, 2, 3]), 1)
  assert.equal(cosine([1, 2, 3], [2, 4, 6]), 1)
  assert.equal(cosine([1, 0], [-1, 0]), -1)
  assert.equal(cosine([1, 0], [0, 1]), 0)
  assert.equal(cosine([0, 0], [1, 1]), 0) // a zero vector is close to nothing, and no division by zero
})

const passages = [
  { id: 1, vector: [1, 0, 0] },
  { id: 2, vector: [0.9, 0.1, 0] },
  { id: 3, vector: [0, 1, 0] },
  { id: 4, vector: [0, 0, 1] },
]

// Rule: rank gives every passage with its score, the closest first.
test('rank orders every passage by similarity, highest first', () => {
  const ranked = rank([1, 0, 0], passages)
  assert.deepEqual(ranked.map((r) => r.passage.id), [1, 2, 3, 4])
  assert.equal(ranked[0].score, 1)
  assert.ok(ranked[1].score > 0.99 && ranked[1].score < 1)
  assert.equal(ranked[2].score, 0)
})

// Rule: select keeps at most perQuery passages, and none below the minimum. An empty list when
// nothing is close enough.
test('select keeps at most perQuery passages and none below the minimum', () => {
  const ranked = rank([1, 0, 0], passages)
  assert.deepEqual(select(ranked, { perQuery: 2, minSimilarity: 0.5 }).map((r) => r.passage.id), [1, 2])
  assert.deepEqual(select(ranked, { perQuery: 3, minSimilarity: 0.5 }).map((r) => r.passage.id), [1, 2])
  assert.deepEqual(select(ranked, { perQuery: 1, minSimilarity: 0 }).map((r) => r.passage.id), [1])
  assert.deepEqual(select(ranked, { perQuery: 3, minSimilarity: 1.5 }), [])
})

// Rule: merge keeps each passage once with its best score and the queries that found it, highest
// score first, and stops at the cap.
test('merge keeps each passage once with its best score and who found it, capped', () => {
  const a = select(rank([1, 0, 0], passages), { perQuery: 2, minSimilarity: 0 }) // 1 then 2
  const b = select(rank([0.8, 0.6, 0], passages), { perQuery: 2, minSimilarity: 0 }) // 2 then 1
  const merged = merge([{ label: 'Warfarin', selected: a }, { label: 'the note', selected: b }], 8)
  assert.deepEqual(merged.map((m) => m.passage.id), [1, 2])
  assert.equal(merged[0].score, 1)
  assert.deepEqual(merged[0].foundBy, ['Warfarin', 'the note'])
  assert.deepEqual(merged[1].foundBy, ['Warfarin', 'the note'])
  assert.ok(merged[1].score > 0.9)
  const capped = merge([{ label: 'q', selected: rank([1, 1, 1], passages) }], 2)
  assert.equal(capped.length, 2)
})
