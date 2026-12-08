// NEW IN WEEK 4. This file did not exist before.
//
// Try the four review prompts on the twelve test cases and count what each version gets right.
// This is the evaluation of slide 32, small enough to read in full: one table, one line per
// case. It is not a test (it costs money and needs the key), so it is a script of its own.
//
// Run with:  npm run try-prompts
// With another model:  set GEMINI_MODEL=gemini-3.5-flash-lite && npm run try-prompts   (Windows)
//                      GEMINI_MODEL=gemini-3.5-flash-lite npm run try-prompts            (Mac, Linux)
//
// Every call goes through the same handler the page uses (review.ts), so what the script measures
// is what the nurse would get. Every call also leaves a usage row, so the AI usage panel shows
// what each version cost afterwards. The free tier allows a few requests a minute, so there is a
// pause between calls; 48 calls take about four minutes.
import { toPatients } from '../src/lib/format.ts'
import type { Patient } from '../src/lib/types.ts'
import { listPatients, openDatabase, recordCall } from './db.ts'
import { generateText } from './gemini.ts'
import { review } from './review.ts'
import { TEST_SET, type TestCase } from './reviewTestSet.ts'
import { VERSIONS, type ReviewVersion } from './reviewVersions.ts'
import { getGeminiKey, getGeminiModel } from './settings.ts'
import type { Visit } from './summarize.ts'

const PAUSE_MS = 4000

/** What one version got right over the twelve cases, and what it cost. */
type Tally = { labels: number; flags: number; tokensIn: number; tokensOut: number; thinking: number; seconds: number; failed: number }

/** What the script reads out of one answer, whichever version wrote it. */
type Read = { urgency: string | null; flags: unknown[] | null | undefined; everything: string; note?: string }

/**
 * Versions 1 to 3 answer in prose with a fixed layout. This is the smallest reading of it: the
 * line that starts with "urgency:", and the lines under "flags:" that start with "- ".
 */
function readText(text: string): Read {
  const urgency = text.match(/^urgency:\s*(\w+)/im)?.[1].toLowerCase() ?? null
  const after = text.split(/^flags:\s*$/im)[1] ?? ''
  const lines = after.split('\n').map((l) => l.trim()).filter((l) => l.startsWith('- ')).map((l) => l.slice(2))
  const flags = lines.length === 0 ? undefined : /^none\b/i.test(lines[0]) ? [] : /^not enough/i.test(lines[0]) ? null : lines
  return { urgency, flags, everything: text }
}

/** Version 4 answers through the handler's checks: a label, or a sentence saying why there is none. */
function readStructured(body: Record<string, unknown>): Read {
  const label = body.label as { urgency: string; reason: string } | null
  const flags = (body.review as { flags: unknown[] | null }).flags
  return { urgency: label?.urgency ?? null, flags, everything: JSON.stringify(body.review) + (label?.reason ?? ''), note: body.unchecked as string | undefined }
}

/** Whether the flags are what the case says they should be: some, none, or null. */
function flagsMatch(flags: Read['flags'], expected: TestCase['flags']): boolean {
  if (expected === 'null') return flags === null
  if (expected === 'none') return Array.isArray(flags) && flags.length === 0
  return Array.isArray(flags) && flags.length > 0
}

async function main() {
  const apiKey = getGeminiKey()
  if (!apiKey) {
    console.error('No Gemini key is saved. Open the app, add one in Settings, and run this again.')
    process.exit(1)
  }
  const model = getGeminiModel()
  const db = openDatabase()
  const patients = toPatients(listPatients(db))
  const visits = new Map<string, Visit>()
  for (const c of TEST_SET) {
    const patient = patients.find((p: Patient) => p.record_no === c.recordNo)
    if (!patient) {
      console.error(`${c.name} (${c.recordNo}) is not in the database. Run npm run db:reset and try again.`)
      process.exit(1)
    }
    visits.set(c.recordNo, { patient, visit: patient.intake })
  }
  const findVisit = (formId: number) => [...visits.values()].find((v) => v.visit.id === formId)

  const versions = Object.values(VERSIONS)
  console.log(`Trying the ${versions.length} review prompts on the ${TEST_SET.length} test cases with ${model}.`)
  console.log(`${versions.length * TEST_SET.length} calls, about ${Math.round((versions.length * TEST_SET.length * PAUSE_MS) / 60_000)} minutes.\n`)

  const tallies = new Map<ReviewVersion, Tally>()
  for (const version of versions) {
    const tally: Tally = { labels: 0, flags: 0, tokensIn: 0, tokensOut: 0, thinking: 0, seconds: 0, failed: 0 }
    tallies.set(version.version, tally)
    console.log(`Version ${version.version}, ${version.name.toLowerCase()}`)
    for (const c of TEST_SET) {
      const result = await review({ formId: visits.get(c.recordNo)!.visit.id }, {
        findVisit,
        apiKey,
        model,
        version: version.version,
        generate: (key, m, system, input, limits) =>
          generateText({ apiKey: key, model: m, system, input, maxOutputTokens: limits.maxOutputTokens, timeoutMs: limits.timeoutMs, thinkingLevel: limits.thinkingLevel, responseSchema: limits.responseSchema }),
        record: (row) => recordCall(db, row),
      })
      const who = `${c.recordNo} ${c.name}`.padEnd(26)
      if (result.status !== 200) {
        tally.failed++
        console.log(`  ${who} FAILED: ${result.body.error}`)
      } else {
        const body = result.body
        const read = version.structured ? readStructured(body) : readText(String(body.text))
        const usage = body.usage as { inputTokens: number; outputTokens: number; thoughtTokens?: number }
        tally.tokensIn += usage.inputTokens
        tally.tokensOut += usage.outputTokens
        tally.thinking += usage.thoughtTokens ?? 0
        tally.seconds += body.seconds as number
        const labelOk = read.urgency === c.expected
        const flagsOk = flagsMatch(read.flags, c.flags)
        const found = c.mustContain.find((w) => read.everything.toLowerCase().includes(w.toLowerCase()))
        if (labelOk) tally.labels++
        if (flagsOk) tally.flags++
        const flagsWord = read.flags === undefined ? 'missing' : read.flags === null ? 'null' : `${read.flags.length}`
        console.log(
          `  ${who} ${(read.urgency ?? 'no label').padEnd(9)} ${labelOk ? 'ok  ' : `MISS (expected ${c.expected})`.padEnd(22)}` +
            `  flags ${flagsWord.padEnd(7)} ${flagsOk ? 'ok  ' : `MISS (expected ${c.flags})`.padEnd(22)}` +
            `  ${found ? `mentions "${found}"` : `MISSES ${c.mustContain.map((w) => `"${w}"`).join(', ')}`}` +
            (read.note ? `\n  ${''.padEnd(26)} ${read.note}` : ''),
        )
      }
      await new Promise((r) => setTimeout(r, PAUSE_MS))
    }
    console.log()
  }

  const n = TEST_SET.length
  const num = (v: number) => v.toLocaleString('en-US')
  console.log(['version'.padEnd(22), 'labels matched', 'expected flags', 'tokens in', 'tokens out', 'of which thinking', 'seconds', 'failed'].map((h, i) => (i ? h.padStart(18) : h)).join(''))
  for (const version of versions) {
    const t = tallies.get(version.version)!
    console.log(
      [`v${version.version} ${version.name.toLowerCase()}`.padEnd(22), `${t.labels} of ${n}`, `${t.flags} of ${n}`, num(t.tokensIn), num(t.tokensOut), num(t.thinking), t.seconds.toFixed(1), String(t.failed)]
        .map((v, i) => (i ? v.padStart(18) : v))
        .join(''),
    )
  }
  console.log('\nA failed call is not counted in any total. The usage panel in the app shows every call, with the version as its feature.')
  console.log('The labels and flags are the instructor\'s own, invented for this course (see reviewTestSet.ts). A match means the model agreed, not that either is right.')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
