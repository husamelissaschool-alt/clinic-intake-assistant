// NEW IN WEEK 7. This file did not exist before.
//
// Run with:  npm test
// The chat's one tool, from the bottom up: what the function returns, the adapter handing on the
// model's request, and a question that takes two calls. No key and no network. Each test is headed
// by the rule it protects.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { answer, MESSAGES, type Deps, type Line, type Question } from '../chat.ts'
import { addExchange, listChat, listPatients, openDatabase, type AnswerNumbers } from '../db.ts'
import { formTextWithDetails } from '../formText.ts'
import { streamText, type Generated, type ModelStep, type Step, type Tool, type ToolRequest } from '../gemini.ts'
import { PAST_VISITS_TOOL, pastVisits, toolResultSteps } from '../pastVisits.ts'
import { toPatients } from '../../src/lib/format.ts'
import type { UsageRecord } from '../usage.ts'

const patients = toPatients(listPatients(openDatabase(':memory:')))
const walter = patients.find((p) => p.last_name === 'Osei')!
const found = { patient: walter, visit: walter.visits[0] }

// ── The function ─────────────────────────────────────────────────────────────────────────────────

// Rule: the tool returns the visits before the one on screen, newest first, and never that visit itself.
test('the past visits are the ones before the visit on screen', () => {
  const past = pastVisits(found)
  assert.equal(past.count, 2)
  assert.deepEqual(past.text.match(/^Visit on .*$/gm), ['Visit on November 10, 2026', 'Visit on August 5, 2026'])
  assert.match(past.text, /Weight 197 lb/)
  assert.doesNotMatch(past.text, /Weight 203 lb/) // today's
  assert.equal(pastVisits({ patient: walter, visit: walter.visits[1] }).count, 1)
  assert.deepEqual(pastVisits({ patient: walter, visit: walter.visits[2] }), { count: 0, text: 'This patient has no earlier visits.' })
})

// Rule: the tool takes no arguments. The server knows whose form is open; the model is not asked.
test('the tool has nothing for the model to fill in', () => {
  assert.deepEqual(PAST_VISITS_TOOL.parameters, { type: 'object', properties: {} })
})

// ── The adapter ──────────────────────────────────────────────────────────────────────────────────

const event = (data: Record<string, unknown>) => `event: ${data.event_type}\ndata: ${JSON.stringify(data)}\n\n`

/** A request for the tool as Google streams it: a thought with its signature, then the function call. */
const REQUEST = [
  event({ event_type: 'step.start', index: 0, step: { type: 'thought' } }),
  event({ event_type: 'step.delta', index: 0, delta: { type: 'thought_signature', signature: 'sig' } }),
  event({ event_type: 'step.stop', index: 0 }),
  event({ event_type: 'step.start', index: 1, step: { type: 'function_call', id: 'call-1', name: 'get_past_visits', arguments: {} } }),
  event({ event_type: 'step.stop', index: 1 }),
  event({ event_type: 'interaction.completed', interaction: { status: 'requires_action', usage: { total_input_tokens: 900, total_output_tokens: 12, total_tokens: 912 } } }),
].join('')

// Rule: the tools go out with the question, and a request for one comes back as a request, with the
// model's steps unchanged. It is not an error that there is no text.
test('streamText hands on a request for a tool', async () => {
  let body: { tools?: Tool[] } = {}
  const fetchFn = (async (_url: string, init: RequestInit) => {
    body = JSON.parse(String(init.body))
    return new Response(REQUEST)
  }) as unknown as typeof fetch
  const result = await streamText({ apiKey: 'k', system: 's', input: [], tools: [PAST_VISITS_TOOL], onText: () => assert.fail('no text'), fetchFn })
  assert.deepEqual(body.tools, [PAST_VISITS_TOOL])
  assert.equal(result.text, '')
  assert.deepEqual(result.toolRequest, {
    name: 'get_past_visits', callId: 'call-1',
    steps: [{ type: 'thought', signature: 'sig' }, { type: 'function_call', id: 'call-1', name: 'get_past_visits', arguments: {} }],
  })
})

// Rule: the result goes back after the model's own steps and carries the id of the request it answers.
test('the result of the tool names the request it answers', () => {
  const steps: ModelStep[] = [{ type: 'thought', signature: 'sig' }]
  assert.deepEqual(toolResultSteps({ name: 'get_past_visits', callId: 'call-1', steps }, 'the visits'), [
    ...steps, { type: 'function_result', name: 'get_past_visits', call_id: 'call-1', result: [{ type: 'text', text: 'the visits' }] },
  ])
})

// ── The handler ──────────────────────────────────────────────────────────────────────────────────

const request = (name = 'get_past_visits'): ToolRequest => ({ name, callId: 'call-1', steps: [{ type: 'function_call', id: 'call-1', name, arguments: {} }] })

/** The chat handler with a model that gives these replies in order. */
function setup(replies: (string | ToolRequest)[]) {
  const sent: { input: (Step | ModelStep)[]; tools?: Tool[] }[] = []
  const saved: (AnswerNumbers & { text: string })[] = []
  const rows: UsageRecord[] = []
  const lines: Line[] = []
  const deps: Deps = {
    findVisit: () => found, apiKey: 'k', model: 'test-model', history: 'all', listChat: () => [],
    addExchange: (_id, _q, text, numbers) => saved.push({ text, ...numbers }),
    record: (row) => rows.push(row),
    stream: async (_k, _m, _s, input, limits, onText): Promise<Generated> => {
      sent.push({ input, tools: limits.tools })
      const reply = replies.shift()!
      const usage = { inputTokens: 1000, outputTokens: 20, totalTokens: 1020 }
      if (typeof reply !== 'string') return { text: '', usage, toolRequest: reply }
      onText(reply)
      return { text: reply, usage }
    },
  }
  const question: Question = { formId: 1, question: 'How much did he weigh last time?', form: formTextWithDetails(walter, walter.visits[0]), found }
  return { deps, question, sent, saved, rows, lines, write: (line: Line) => { lines.push(line) } }
}

// Rule: a question the form answers is one call, as in Week 5, and says that nothing was looked up.
test('a question that needs no lookup is one call', async () => {
  const s = setup(['The form lists "Contrast dye".'])
  await answer(s.question, s.deps, s.write)
  assert.deepEqual([s.sent.length, s.rows.length, s.saved[0].pastVisits], [1, 1, null])
  assert.ok(!s.lines.some((l) => l.type === 'lookup'))
})

// Rule: when the model asks, our code reads the visits and a second call answers. The second call
// has no tool, so there is one lookup at most. The page hears about the lookup before the answer,
// each call has its usage row, and the answer is saved with the numbers of both.
test('a lookup takes two calls and is saved with the answer', async () => {
  const s = setup([request(), 'The note on November 10, 2026 says "Weight 197 lb".'])
  await answer(s.question, s.deps, s.write)
  assert.deepEqual(s.sent.map((c) => c.tools?.length ?? 0), [1, 0])
  assert.deepEqual(s.sent[1].input.map((step) => step.type), ['user_input', 'function_call', 'function_result'])
  assert.match(JSON.stringify(s.sent[1].input[2]), /Weight 197 lb/)
  assert.deepEqual(s.lines.map((l) => l.type), ['lookup', 'text', 'done'])
  assert.equal(s.rows.length, 2)
  assert.deepEqual([s.saved[0].pastVisits, s.saved[0].inputTokens, s.saved[0].outputTokens], [2, 2000, 40])
})

// Rule: after a lookup a quote may come from the form or from a past visit, and from nowhere else.
// Without a lookup, the past visits do not count: the model was never shown them.
test('the source check follows what the model was shown', async () => {
  const unchecked = async (replies: (string | ToolRequest)[]) => {
    const s = setup(replies)
    await answer(s.question, s.deps, s.write)
    return s.saved[0].unchecked
  }
  assert.equal(await unchecked([request(), 'It says "Weight 197 lb" and today "Weight 203 lb".']), false)
  assert.equal(await unchecked([request(), 'It says "Weight 188 lb".']), true)
  assert.equal(await unchecked(['It says "Weight 197 lb".']), true)
})

// Rule: the model can ask for anything; our code runs only the tool it offered. Nothing is saved.
test('a request for a tool that was not offered is not run', async () => {
  const s = setup([request('delete_patient')])
  await answer(s.question, s.deps, s.write)
  assert.deepEqual(s.lines, [{ type: 'error', error: MESSAGES.unknownTool, stopped: false, attempts: 1 }])
  assert.deepEqual([s.sent.length, s.saved.length], [1, 0])
})

// ── The table ────────────────────────────────────────────────────────────────────────────────────

// Rule: a database from Week 6 gains the new column on the next start and keeps its conversations.
test('a Week 6 conversation survives the new column', () => {
  const folder = mkdtempSync(join(tmpdir(), 'clinic-'))
  const path = join(folder, 'clinic.sqlite')
  openDatabase(path).close()
  const old = new DatabaseSync(path)
  old.exec('ALTER TABLE chat_messages DROP COLUMN past_visits')
  old.exec("INSERT INTO chat_messages (form_id, role, text, at) VALUES (1, 'assistant', 'kept', '2026-12-11')")
  old.close()
  const db = openDatabase(path)
  addExchange(db, 1, 'q', 'a', { unchecked: false, inputTokens: 1, outputTokens: 1, seconds: 1, pastVisits: 2 })
  assert.deepEqual(listChat(db, 1).map((m) => [m.text, m.pastVisits]), [['kept', null], ['q', null], ['a', 2]])
  db.close()
  rmSync(folder, { recursive: true })
})
