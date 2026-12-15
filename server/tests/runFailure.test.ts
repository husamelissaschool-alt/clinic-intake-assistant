// NEW IN WEEK 8 (December 14). The Scores panel's message when a run comes back as an error.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runFailure } from '../../src/features/scores/runFailure.ts'

test("the scoring route's own reason is shown as it is", () => {
  assert.equal(runFailure(JSON.stringify({ error: 'A scoring run is already going. Wait for it to finish.' })), 'A scoring run is already going. Wait for it to finish.')
})

test("an empty reply, the dev proxy's when the server dropped mid-run, names the restart and the class command", () => {
  const message = runFailure('')
  assert.match(message, /connection to the server dropped/)
  assert.match(message, /npm run class/)
})

test('any other reply is the server erroring, with the terminal as the place to look', () => {
  assert.match(runFailure('<!DOCTYPE html><pre>TypeError</pre>'), /server hit an error/)
  assert.match(runFailure(JSON.stringify({ message: 'no error field' })), /server hit an error/)
})
