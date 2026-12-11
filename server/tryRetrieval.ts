// NEW IN WEEK 6. This file did not exist before.
//
// Try retrieval on the test set and print where the expected section landed for each line of the
// form. This is the measurement behind the one number in retrieval.ts and the "how close" slide:
// it is not a test (it costs one embedding call and needs the key), so it is a script of its own.
//
// Run with:  npm run try-retrieval
// It needs the index file (npm run index-documents).
//
// Every query is built and embedded exactly as the handler does it (rulesQueries.ts, one Find
// rules call) and scored with the same function (retrieval.ts), so what the script measures is
// what the nurse's check would send.
import { toPatients } from '../src/lib/format.ts'
import { embedModel } from './callModel.ts'
import { loadIndex } from './clinicIndex.ts'
import { listPatients, openDatabase, recordCall } from './db.ts'
import { EMBEDDING_MODEL, embedTexts } from './gemini.ts'
import { RULES_SENT, topPassages } from './retrieval.ts'
import { RETRIEVAL_SET } from './retrievalTestSet.ts'
import { FIND_LIMITS } from './rulesCheck.ts'
import { queriesFor } from './rulesQueries.ts'
import { getGeminiKey } from './settings.ts'

async function main() {
  const apiKey = getGeminiKey()
  if (!apiKey) {
    console.error('No Gemini key is saved. Open the app, add one in Settings, and run this again.')
    process.exit(1)
  }
  const loaded = loadIndex()
  if (!loaded.ok) {
    console.error(loaded.error)
    process.exit(1)
  }
  const passages = loaded.index.passages
  const db = openDatabase()
  const patients = toPatients(listPatients(db))

  // The query text for each case, built as the app builds it.
  const texts: string[] = []
  for (const c of RETRIEVAL_SET) {
    const patient = patients.find((p) => p.record_no === c.recordNo)
    if (!patient) {
      console.error(`${c.name} (${c.recordNo}) is not in the database. Run npm run db:reset and try again.`)
      process.exit(1)
    }
    const query = queriesFor(patient.intake).find((q) => q.label === c.label)
    if (!query) {
      console.error(`${c.name}'s form has no line labelled "${c.label}". The seed or the test set changed.`)
      process.exit(1)
    }
    texts.push(query.text)
  }

  console.log(`Embedding ${texts.length} lines of the forms with ${EMBEDDING_MODEL} and scoring ${passages.length} passages for each.\n`)
  const find = await embedModel('Find rules', texts.map((text) => ({ text })), 'query', FIND_LIMITS, {
    apiKey, model: EMBEDDING_MODEL, record: (row) => recordCall(db, row),
    embed: (key, model, t, kind, limits) => embedTexts({ apiKey: key, model, texts: t, kind, timeoutMs: limits.timeoutMs }),
  })
  if (!find.ok) {
    console.error(`The embedding call failed: ${find.error}`)
    process.exit(1)
  }

  let first = 0
  let withinSent = 0
  const scored = RETRIEVAL_SET.filter((c) => c.expected.length > 0).length
  for (const [i, c] of RETRIEVAL_SET.entries()) {
    const ranked = topPassages([{ label: c.label, vector: find.vectors[i] }], passages, passages.length)
    console.log(`${`${c.name}, ${c.label}`.padEnd(44)} "${texts[i]}"`)
    if (c.expected.length === 0) {
      console.log(`  should find nothing; closest was ${ranked[0].passage.section} at ${ranked[0].score.toFixed(3)}`)
    } else {
      const position = ranked.findIndex((r) => c.expected.some((e) => e.document === r.passage.document && e.section === r.passage.section))
      if (position === 0) first++
      if (position >= 0 && position < RULES_SENT) withinSent++
      const hit = ranked[position]
      console.log(`  expected ${c.expected.map((e) => e.section).join(' or ')}: ${position === -1 ? 'NOT FOUND' : position === 0 ? `first, ${hit.score.toFixed(3)}` : `at position ${position + 1}, ${hit.score.toFixed(3)} (first was ${ranked[0].passage.section}, ${ranked[0].score.toFixed(3)})`}`)
    }
    console.log(`  top four: ${ranked.slice(0, RULES_SENT).map((r) => `${r.passage.section} ${r.score.toFixed(3)}`).join(' · ')}`)
  }
  console.log()
  console.log(`Expected section first: ${first} of ${scored}. Among the ${RULES_SENT} sent: ${withinSent} of ${scored}.`)
  console.log(`The embedding call left one usage row (Find rules, ${find.usage.inputTokens} tokens in, ${find.seconds} seconds).`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
