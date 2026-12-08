// NEW IN WEEK 2. This file did not exist in the baseline.
//
// Run with:  npm test
// These tests use a fake model and a fake patient, so they need no key, no network and no money.
// The fake model exists only here. The running app never invents an answer.
// Each test is headed by the rule it protects, so a failing test tells you which rule broke.
//
// Week 3: the handler now takes a `record` function and the fake model takes the limits as a fifth
// argument. The Week 2 tests are kept and adjusted; the new tests sit between Week 3 markers, and
// the retry logic itself has its own file, retry.test.ts.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { toPatients } from '../../src/lib/format.ts'
import type { IntakeFormRow, PatientRow } from '../../src/lib/types.ts'
import { formText } from '../formText.ts'
import { generateText, MODEL, ProviderError } from '../gemini.ts'
import { getGeminiKey, getGeminiModel, keyStatus, modelStatus, readSettings, writeSettings } from '../settings.ts'
import { LIMITS, summarize, SYSTEM_INSTRUCTION, type Deps, type Visit } from '../summarize.ts'
// ── Week 3 ─────────────────────────────────────────────────────────────────────────────────────
import type { UsageRecord } from '../usage.ts'
// ── end Week 3 ─────────────────────────────────────────────────────────────────────────────────

/** One fictional visit, half filled in, the way a paper form comes back. */
const form: IntakeFormRow = {
  id: 7, visit_date: '2027-01-19', arrived_at: '09:00',
  reason: 'Cough for a week.', started: 'A week ago', better_worse: '', pain_score: 2, fever_at_home: '',
  symptoms: ['Cough'], conditions: ['Asthma or COPD'], surgeries: [{ what: 'Appendix out', year: '2009' }], family_history: [],
  medications: [{ name: 'Albuterol', dose: '2 puffs', frequency: 'As needed', last_taken: 'This morning', prescribed_by: 'Dr. Example' }],
  no_medications: false, blood_thinner: 'No',
  allergies: [], no_known_allergies: true,
  tobacco: 'Never', alcohol: '', pregnancy: 'Does not apply', recent_travel: '', exposure_ill: '',
  preferred_times: 'Afternoons', notes: '',
  temperature: '99.1 °F', pulse: '', blood_pressure: '', oxygen: '',
  nurse_note: '', signed_by: 'Patient', signed_at: '08:55', scan_file: null,
}

/** One fictional patient, in the shape the database returns, with the visit above as today's form. */
const row: PatientRow = {
  id: 'p1', record_no: '000-001', first_name: 'Nadia', middle_initial: '', last_name: 'Farouk',
  date_of_birth: '1980-01-01', sex: 'Female', phone: '555-0100', email: 'test@example.com', language: 'English', interpreter_needed: false,
  address: { street: '12 Example Lane', city: 'Port Ellery', state: 'CA', zip: '93888' },
  emergency_contact: { name: 'Someone Close', relation: 'Friend', phone: '555-0101' },
  insurance: { company: 'Example Plan', plan: 'Basic', member_id: 'MEMBER-123', group_no: 'GRP-1' },
  primary_care: 'Dr. Regular, Elsewhere Clinic', pharmacy: 'Corner Pharmacy', preferred_contact: 'Email',
  intake_forms: [form],
}
const patient = toPatients([row])[0]
const visit: Visit = { patient, visit: patient.intake }

/** The usage numbers a real call might report. Every fake answer carries them. */
const usage = { inputTokens: 214, outputTokens: 58, totalTokens: 431 }
/** A model that always answers the same summary, instantly and for free. */
const fakeModel = async () => ({ text: 'A four line summary.', usage })
// ── Week 3 ─────────────────────────────────────────────────────────────────────────────────────
/** Retries without the real pauses: the tests must not wait a second between attempts. */
const instantly = { sleep: async () => {}, random: () => 0 }
// ── end Week 3 ─────────────────────────────────────────────────────────────────────────────────
/** Dependencies that work: a key, a visit lookup that knows form 7, the fake model, and a record sink. */
const working: Deps = {
  findVisit: (id) => (id === 7 ? visit : undefined),
  apiKey: 'test-key',
  model: 'test-model',
  generate: fakeModel,
  record: () => {},
  retry: instantly,
}

// Rule: the handler sends the server's instructions and the form text to the model, with the key,
// the model name and the limits it was given, and returns { summary, usage, seconds, attempts }.
test('returns the summary and the token counts', async () => {
  const seen: unknown[] = []
  const result = await summarize({ formId: 7 }, {
    ...working,
    generate: async (apiKey, model, system, input, limits) => { seen.push(apiKey, model, system, input, limits); return fakeModel() },
  })
  assert.equal(result.status, 200)
  assert.deepEqual(seen, ['test-key', 'test-model', SYSTEM_INSTRUCTION, formText(patient, patient.intake), LIMITS])
  const { seconds, ...rest } = result.body
  assert.deepEqual(rest, { summary: 'A four line summary.', usage, attempts: 1 })
  assert.equal(typeof seconds, 'number')
})

// Rule: the text sent to the model carries the form, not the person. Name, date of birth, phone,
// email, address, emergency contact, insurance, doctor and pharmacy stay on this computer. The
// age goes instead of the date of birth, and a box left blank is sent as "left blank".
test('the form text carries the form and leaves the identifying details out', () => {
  const text = formText(patient, patient.intake)
  for (const expected of ['47-year-old female', 'Cough for a week.', 'Albuterol, 2 puffs, As needed, last taken This morning', 'Appendix out (2009)', 'Asthma or COPD', 'no known allergies, box checked', 'temperature 99.1 °F', 'Fever measured at home: left blank']) {
    assert.ok(text.includes(expected), `form text should include "${expected}"`)
  }
  for (const secret of ['Nadia', 'Farouk', '1980', '555-0100', 'test@example.com', 'Example Lane', 'Someone Close', 'MEMBER-123', 'Example Plan', 'Dr. Regular', 'Corner Pharmacy']) {
    assert.ok(!text.includes(secret), `form text must not include ${secret}`)
  }
})

// Rule: bad input is refused before the model is called (job 1), and an unknown visit is 404 (job 3).
// `calls` proves the fake model was never asked.
test('refuses bad input and unknown visits without calling the model', async () => {
  let calls = 0
  const counting: Deps = { ...working, generate: async () => { calls++; return fakeModel() } }
  for (const payload of [null, {}, { formId: '7' }, { formId: 1.5 }, { formId: -1 }]) {
    assert.equal((await summarize(payload, counting)).status, 400, JSON.stringify(payload))
  }
  assert.equal((await summarize({ formId: 99 }, counting)).status, 404)
  assert.equal(calls, 0)
})

// Rule: without a key there is no call and no made-up answer, only a message that says what to do (job 2).
test('without a key, says to add one in Settings and does not call the model', async () => {
  let calls = 0
  const result = await summarize({ formId: 7 }, { ...working, apiKey: undefined, generate: async () => { calls++; return fakeModel() } })
  assert.equal(result.status, 503)
  assert.match(String(result.body.error), /Settings/)
  assert.equal(calls, 0)
})

// Rule: the provider's own error text never reaches the browser, because it can contain the key.
// 429 maps to "busy", a refused key maps to 401 "check it in Settings", an unknown model maps to
// 404 naming the model so it can be changed in Settings, an overloaded provider to 503.
// (Week 3: the 429 and 503 answers arrive after the retries are used up; see the tests below.)
test('hides provider errors from the browser', async () => {
  const failingWith = (status: number): Deps => ({ ...working, generate: async () => { throw new ProviderError(status, 'quota_exceeded for key AIza-secret') } })
  const busy = await summarize({ formId: 7 }, failingWith(429))
  const badKey = await summarize({ formId: 7 }, failingWith(400))
  const gone = await summarize({ formId: 7 }, failingWith(404))
  const down = await summarize({ formId: 7 }, failingWith(503))
  assert.equal(busy.status, 429)
  assert.equal(badKey.status, 401)
  assert.equal(gone.status, 404)
  assert.match(String(gone.body.error), /test-model/)
  assert.match(String(gone.body.error), /Settings/)
  assert.equal(down.status, 503)
  assert.ok(!JSON.stringify([busy.body, badKey.body, gone.body, down.body]).includes('AIza'))
})

// ── Week 3 ─────────────────────────────────────────────────────────────────────────────────────
// Rule: a "busy" answer is retried, and the nurse never hears about a retry that worked. The
// reply says how many attempts it took, so the card and the usage panel can show it.
test('retries a 429 and reports the attempts', async () => {
  let calls = 0
  const result = await summarize({ formId: 7 }, {
    ...working,
    generate: async () => { calls++; if (calls === 1) throw new ProviderError(429, 'busy'); return fakeModel() },
  })
  assert.equal(result.status, 200)
  assert.equal(calls, 2)
  assert.equal(result.body.attempts, 2)
})

// Rule: when every attempt is refused with 429, the message says how many attempts were made and
// names the daily limit, because a 429 that will not go away usually means the allowance is gone.
test('after three 429s, says so plainly and mentions the daily limit', async () => {
  let calls = 0
  const result = await summarize({ formId: 7 }, { ...working, generate: async () => { calls++; throw new ProviderError(429, 'RESOURCE_EXHAUSTED') } })
  assert.equal(calls, LIMITS.maxAttempts)
  assert.equal(result.status, 429)
  assert.equal(result.body.attempts, 3)
  assert.match(String(result.body.error), /3 attempts/)
  assert.match(String(result.body.error), /daily limit/)
})

// Rule: a refused key (401) and an unknown model (404) are never retried. Waiting changes nothing
// about a wrong key, and each retry would cost the person another wait.
test('does not retry a refused key or an unknown model', async () => {
  for (const status of [400, 401, 403, 404]) {
    let calls = 0
    await summarize({ formId: 7 }, { ...working, generate: async () => { calls++; throw new ProviderError(status, 'no') } })
    assert.equal(calls, 1, `status ${status} must not be retried`)
  }
})

// Rule: a timeout is retried, and if every attempt times out the nurse gets a plain message with
// the limit in seconds, not a hung screen and not the provider's words.
test('retries a timeout and then gives a plain message', async () => {
  let calls = 0
  const result = await summarize({ formId: 7 }, { ...working, generate: async () => { calls++; throw new ProviderError(504, 'The call took longer than 10 seconds.') } })
  assert.equal(calls, 3)
  assert.equal(result.status, 504)
  assert.match(String(result.body.error), /10 seconds/)
  assert.match(String(result.body.error), /3 attempts/)
})

// Rule: every call leaves exactly one usage record, success or failure, and the record holds
// numbers and labels only. The form text, the patient's name, the answer and the key are not in it.
test('records one usage row per call, without any text from the form', async () => {
  const rows: UsageRecord[] = []
  const record = (row: UsageRecord) => rows.push(row)
  await summarize({ formId: 7 }, { ...working, record })
  await summarize({ formId: 7 }, { ...working, record, generate: async () => { throw new ProviderError(401, 'key AIza-secret refused') } })
  assert.equal(rows.length, 2)
  assert.deepEqual(
    rows.map((r) => [r.feature, r.model, r.inputTokens, r.outputTokens, r.attempts, r.outcome]),
    [['Summarize', 'test-model', 214, 58, 1, 'success'], ['Summarize', 'test-model', 0, 0, 1, 'key_refused']],
  )
  const text = JSON.stringify(rows)
  for (const secret of ['Cough', 'Albuterol', 'Nadia', 'Farouk', 'A four line summary', 'test-key', 'AIza']) {
    assert.ok(!text.includes(secret), `a usage record must not include ${secret}`)
  }
  assert.ok(rows.every((r) => !Number.isNaN(Date.parse(r.at))), 'each record carries a parseable time')
})

// Rule: a request that was refused before the model was asked (no key, unknown visit) leaves no
// usage record, because no call was made and nothing was spent.
test('a refused request leaves no usage record', async () => {
  const rows: UsageRecord[] = []
  const record = (row: UsageRecord) => rows.push(row)
  await summarize({ formId: 99 }, { ...working, record })
  await summarize({ formId: 7 }, { ...working, record, apiKey: undefined })
  assert.equal(rows.length, 0)
})
// ── end Week 3 ─────────────────────────────────────────────────────────────────────────────────

// Rule: the model name has three layers: the environment, then the settings file, then the
// default in gemini.ts. A fresh copy with no settings uses the default.
test('the model falls back to the default and can be changed in the settings file', () => {
  const dir = mkdtempSync(join(tmpdir(), 'clinic-model-'))
  const path = join(dir, 'settings.json')
  const savedModel = process.env.GEMINI_MODEL
  delete process.env.GEMINI_MODEL
  try {
    assert.equal(getGeminiModel(path), MODEL)
    assert.deepEqual(modelStatus(path), { name: MODEL, source: 'default', default: MODEL })
    writeSettings({ geminiModel: 'another-model' }, path)
    assert.equal(getGeminiModel(path), 'another-model')
    assert.equal(modelStatus(path).source, 'settings')
    process.env.GEMINI_MODEL = 'env-model'
    assert.equal(getGeminiModel(path), 'env-model')
    assert.equal(modelStatus(path).source, 'environment')
  } finally {
    if (savedModel !== undefined) process.env.GEMINI_MODEL = savedModel
    else delete process.env.GEMINI_MODEL
    rmSync(dir, { recursive: true, force: true })
  }
})

// Rule: the key is stored on the server and the page only ever learns a four-character hint.
test('the settings file keeps the key and the status never shows it in full', () => {
  const dir = mkdtempSync(join(tmpdir(), 'clinic-settings-'))
  const path = join(dir, 'settings.json')
  const saved = process.env.GEMINI_API_KEY
  delete process.env.GEMINI_API_KEY
  try {
    assert.deepEqual(readSettings(path), {})
    assert.deepEqual(keyStatus(path), { saved: false, source: null, hint: '' })
    writeSettings({ geminiApiKey: 'AIza-example-key-9876' }, path)
    assert.equal(getGeminiKey(path), 'AIza-example-key-9876')
    assert.deepEqual(keyStatus(path), { saved: true, source: 'settings', hint: '9876' })
    assert.ok(!JSON.stringify(keyStatus(path)).includes('example'))
  } finally {
    if (saved !== undefined) process.env.GEMINI_API_KEY = saved
    rmSync(dir, { recursive: true, force: true })
  }
})

// Rule: the adapter sends the key in a header (not in the URL), asks the provider not to store the
// exchange, and still finds the answer when a "thought" step comes before the model_output step.
// The fake fetch records the request so the test can inspect it.
test('the adapter sends the key in a header, turns storage off and finds the answer after a thought step', async () => {
  let request: { url: string; init: RequestInit } | undefined
  const fetchFn = (async (url: string, init: RequestInit) => {
    request = { url, init }
    return new Response(JSON.stringify({
      status: 'completed',
      steps: [{ type: 'thought', signature: 'abc' }, { type: 'model_output', content: [{ type: 'text', text: ' The answer. ' }] }],
      usage: { total_input_tokens: 8, total_output_tokens: 12, total_tokens: 197 },
    }), { status: 200 })
  }) as unknown as typeof fetch
  const result = await generateText({ apiKey: 'test-key', model: 'chosen-model', system: 'Be brief.', input: 'Hello', maxOutputTokens: 321, fetchFn })
  assert.deepEqual(result, { text: 'The answer.', usage: { inputTokens: 8, outputTokens: 12, thoughtTokens: 0, totalTokens: 197 } }) // Week 4: thoughtTokens joined the usage
  const body = JSON.parse(request!.init.body as string)
  assert.equal(request!.url, 'https://generativelanguage.googleapis.com/v1beta/interactions')
  assert.equal((request!.init.headers as Record<string, string>)['x-goog-api-key'], 'test-key')
  assert.equal(body.model, 'chosen-model')
  assert.equal(body.store, false)
  assert.equal(body.system_instruction, 'Be brief.')
  assert.equal(body.generation_config.max_output_tokens, 321) // Week 3: the feature's cap reaches the request
  assert.ok(!request!.url.includes('test-key'))
  assert.ok(request!.init.signal instanceof AbortSignal) // Week 3: every request carries a time limit
})

// ── Week 3 ─────────────────────────────────────────────────────────────────────────────────────
// Rule: when the time limit passes the adapter raises a 504 of our own, and when the request never
// reaches the provider it raises status 0. Both are ProviderErrors, so retry.ts can decide about
// them like any other failure.
test('the adapter turns a timeout into 504 and a dropped connection into status 0', async () => {
  const neverAnswers = ((_url: string, init: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      init.signal!.addEventListener('abort', () => reject(init.signal!.reason))
    })) as unknown as typeof fetch
  // On Node 22 the timer behind AbortSignal.timeout does not keep the process alive. With a fetch
  // that never answers there is nothing else to wait for, so the test runner sees the process
  // draining and cancels this test and the next one. An ordinary timer, cleared when the test
  // ends, holds the door open. Node 24 does not need it. The adapter itself is unchanged: in the
  // running app the real network request keeps the process alive.
  const keepAlive = setTimeout(() => {}, 5000)
  try {
    await assert.rejects(
      generateText({ apiKey: 'k', system: 's', input: 'i', timeoutMs: 20, fetchFn: neverAnswers }),
      (e: ProviderError) => e.status === 504 && /0.02 seconds/.test(e.message),
    )
  } finally {
    clearTimeout(keepAlive)
  }
  const noNetwork = (async () => { throw new TypeError('fetch failed') }) as unknown as typeof fetch
  await assert.rejects(generateText({ apiKey: 'k', system: 's', input: 'i', fetchFn: noNetwork }), (e: ProviderError) => e.status === 0)
})
// ── end Week 3 ─────────────────────────────────────────────────────────────────────────────────

// Rule: a failed HTTP call and an empty answer both become a ProviderError with a status the
// handler can map, instead of an undefined that would crash the server.
test('the adapter raises a ProviderError on a failed call and on an empty answer', async () => {
  const failing = (async () => new Response('{}', { status: 404 })) as unknown as typeof fetch
  await assert.rejects(generateText({ apiKey: 'k', system: 's', input: 'i', fetchFn: failing }), (e: ProviderError) => e.status === 404)
  const empty = (async () => new Response(JSON.stringify({ steps: [{ type: 'thought' }] }), { status: 200 })) as unknown as typeof fetch
  await assert.rejects(generateText({ apiKey: 'k', system: 's', input: 'i', fetchFn: empty }), (e: ProviderError) => e.status === 502)
})
