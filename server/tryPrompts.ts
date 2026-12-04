// NEW IN WEEK 4. This file did not exist before.
//
// Run with:  npm run try-prompts        (the server does not need to be running)
//
// The loop of the week's slide 31, as one command: run the test set, compare with the answers,
// read what it cost. Every prompt version is sent every one of the six patients, with the saved
// key and the saved model, through the same handler the button uses. One table at the end.
//
// Honesty rules. A failed call is printed as failed and counted in no total. Nothing is estimated
// or made up. Every call is a real call: 24 of them, paced so a free key is not refused, and each
// one lands in the AI usage panel under its version's name, like any other call.
import { listPatients, openDatabase, recordCall } from './db.ts'
import { generateText } from './gemini.ts'
import { intake } from './intake.ts'
import { TEST_SET } from './intakeTestSet.ts'
import { getGeminiKey, getGeminiModel } from './settings.ts'
import { VERSIONS, type UrgencyVersion } from './urgencyVersions.ts'
import { toPatients } from '../src/lib/format.ts'
import type { CallLimits } from './callModel.ts'

/** The pause between calls. A free key allows a handful of requests a minute; 4 seconds keeps well under that. */
const PAUSE_MS = 4000

const apiKey = getGeminiKey()
if (!apiKey) {
  console.error('No Gemini key is saved. Start the app, paste a key in Settings and save it, then run this again.')
  process.exit(1)
}
const model = getGeminiModel()
const db = openDatabase()
const patients = toPatients(listPatients(db))
const versions = [1, 2, 3, 4] as const

/** One real call to the adapter, exactly as index.ts wires it. */
function generate(key: string, m: string, system: string, input: string, limits: CallLimits) {
  return generateText({ apiKey: key, model: m, system, input, maxOutputTokens: limits.maxOutputTokens, timeoutMs: limits.timeoutMs, thinkingLevel: limits.thinkingLevel, responseSchema: limits.responseSchema })
}

type Row = { matched: number; found: number; inputTokens: number; outputTokens: number; thoughtTokens: number; seconds: number; failed: number }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const pad = (s: string | number, n: number) => String(s).padEnd(n)
const num = (s: string | number, n: number) => String(s).padStart(n)

console.log(`Trying ${versions.length} prompt versions on ${TEST_SET.length} patients with ${model}: ${versions.length * TEST_SET.length} calls, ${PAUSE_MS / 1000} s apart.\n`)

const table: Record<UrgencyVersion, Row> = { 1: empty(), 2: empty(), 3: empty(), 4: empty() }
let first = true
for (const version of versions) {
  const info = VERSIONS[version]
  console.log(`Version ${version}, ${info.name} (${info.feature}; thinking ${info.limits.thinkingLevel}, time limit ${info.limits.timeoutMs / 1000} s)`)
  for (const testCase of TEST_SET) {
    if (!first) await sleep(PAUSE_MS)
    first = false
    const result = await intake({ patientId: testCase.patientId }, {
      findPatient: (id) => patients.find((p) => p.id === id),
      apiKey, model, version, generate,
      record: (row) => recordCall(db, row),
    })
    const row = table[version]
    const line = `  ${pad(testCase.name, 16)} expected ${pad(testCase.expected, 8)}`
    if (result.status !== 200) {
      row.failed++
      console.log(`${line} FAILED: ${String(result.body.error)}`)
      continue
    }
    const body = result.body as { text?: string; flag?: { urgency: string; reason: string } | null; unchecked?: string; intake?: unknown; usage: { inputTokens: number; outputTokens: number; thoughtTokens?: number }; seconds: number }
    // Where the label and the words are, for each kind of answer.
    const text = body.text ?? JSON.stringify({ ...(body.intake as object), reason: body.flag?.reason ?? body.unchecked })
    const got = body.text ? (/^urgency:\s*(urgent|soon|routine)\b/im.exec(body.text)?.[1] ?? 'no label') : body.flag?.urgency ?? 'no flag'
    const matched = got === testCase.expected
    const phrase = testCase.mustContain.find((p) => text.toLowerCase().includes(p.toLowerCase()))
    row.matched += matched ? 1 : 0
    row.found += phrase ? 1 : 0
    row.inputTokens += body.usage.inputTokens
    row.outputTokens += body.usage.outputTokens
    row.thoughtTokens += body.usage.thoughtTokens ?? 0
    row.seconds += body.seconds
    const note = body.unchecked ? `  (${body.unchecked.replace(/^The assistant's answer could not be checked: /, '').replace(/\. Read the form as usual\.$/, '')})` : ''
    console.log(`${line} got ${pad(got, 8)} ${matched ? 'ok  ' : 'MISS'}  mentions: ${pad(phrase ?? 'none of ' + testCase.mustContain.join('/'), 26)} ${num(body.seconds.toFixed(1), 5)} s  ${num(body.usage.inputTokens, 5)} in / ${num(body.usage.outputTokens, 5)} out${note}`)
  }
  console.log('')
}

console.log('Version  Labels matched  Must-contain found  Tokens in  Tokens out  of which thinking  Seconds  Failed')
for (const version of versions) {
  const r = table[version]
  const n = TEST_SET.length - r.failed
  console.log(`${pad(version, 8)} ${num(`${r.matched} of ${n}`, 14)}  ${num(`${r.found} of ${n}`, 18)}  ${num(r.inputTokens, 9)}  ${num(r.outputTokens, 10)}  ${num(r.thoughtTokens, 17)}  ${num(r.seconds.toFixed(1), 7)}  ${num(r.failed, 6)}`)
}
console.log('\nTokens and seconds are sums over the calls that answered. Thinking tokens are included in "Tokens out", because they are billed as output.')
console.log('Every call above is in the AI usage panel under its version\'s name.')
db.close()

function empty(): Row {
  return { matched: 0, found: 0, inputTokens: 0, outputTokens: 0, thoughtTokens: 0, seconds: 0, failed: 0 }
}
