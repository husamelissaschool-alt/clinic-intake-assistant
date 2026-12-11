// NEW IN WEEK 6. This file did not exist before.
//
// Try retrieval on the test set and print where the expected passage landed for each line of the
// form. This is the measurement behind the numbers in retrieval.ts: it is not a test (it costs a
// few embedding calls and needs the key), so it is a script of its own.
//
// Run with:  npm run try-retrieval
// It needs the documents indexed first (Settings, or npm run index-documents).
//
// Every query is built and embedded exactly as the handler does it (rulesQueries.ts, one Find
// rules call), and ranked with the same functions (retrieval.ts), so what the script measures is
// what the nurse's check would send. The last lines report the two numbers MIN_SIMILARITY must sit
// between: the lowest score of an expected passage that came first, and the highest score of any
// passage for a line that should find nothing.
import { toPatients } from '../src/lib/format.ts'
import { embedModel } from './callModel.ts'
import { listPassages, listPatients, openDatabase, recordCall } from './db.ts'
import { cannotSearch, indexState } from './documentIndex.ts'
import { EMBEDDING_MODEL, embedTexts } from './gemini.ts'
import { MIN_SIMILARITY, rank } from './retrieval.ts'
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
  const db = openDatabase()
  const refused = cannotSearch(indexState(db))
  if (refused) {
    console.error(refused.replace('Open Settings and click Index documents.', 'Run npm run index-documents first.'))
    process.exit(1)
  }
  const stored = listPassages(db)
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

  console.log(`Embedding ${texts.length} lines of the forms with ${EMBEDDING_MODEL} and ranking ${stored.length} passages for each.\n`)
  const find = await embedModel('Find rules', texts.map((text) => ({ text })), 'query', FIND_LIMITS, {
    apiKey, model: EMBEDDING_MODEL, record: (row) => recordCall(db, row),
    embed: (key, model, t, kind, limits) => embedTexts({ apiKey: key, model, texts: t, kind, timeoutMs: limits.timeoutMs }),
  })
  if (!find.ok) {
    console.error(`The embedding call failed: ${find.error}`)
    process.exit(1)
  }

  let hitsFirst = 0
  let hitsTop3 = 0
  let lowestHitScore = Infinity
  let highestNoiseScore = -Infinity
  const scored = RETRIEVAL_SET.length - RETRIEVAL_SET.filter((c) => c.expected.length === 0).length
  for (const [i, c] of RETRIEVAL_SET.entries()) {
    const ranked = rank(find.vectors[i], stored)
    const who = `${c.name}, ${c.label}`.padEnd(44)
    console.log(`${who} "${texts[i]}"`)
    if (c.expected.length === 0) {
      const top = ranked[0]
      highestNoiseScore = Math.max(highestNoiseScore, top.score)
      console.log(`  should find nothing; closest was ${top.passage.section} (${top.passage.document}) at ${top.score.toFixed(3)}`)
    } else {
      const position = ranked.findIndex((r) => c.expected.some((e) => e.document === r.passage.document && e.section === r.passage.section))
      const hit = ranked[position]
      if (position === 0) {
        hitsFirst++
        lowestHitScore = Math.min(lowestHitScore, hit.score)
      }
      if (position >= 0 && position < 3) hitsTop3++
      console.log(`  expected ${c.expected.map((e) => e.section).join(' or ')}: ${position === -1 ? 'NOT FOUND' : position === 0 ? `first, ${hit.score.toFixed(3)}` : `at position ${position + 1}, ${hit.score.toFixed(3)} (first was ${ranked[0].passage.section}, ${ranked[0].score.toFixed(3)})`}`)
    }
    console.log(`  top three: ${ranked.slice(0, 3).map((r) => `${r.passage.section} ${r.score.toFixed(3)}`).join(' · ')}`)
  }
  console.log()
  console.log(`Expected passage first: ${hitsFirst} of ${scored}. In the top three: ${hitsTop3} of ${scored}.`)
  console.log(`Lowest score of an expected passage that came first: ${Number.isFinite(lowestHitScore) ? lowestHitScore.toFixed(3) : 'none'}.`)
  console.log(`Highest score for a line that should find nothing: ${Number.isFinite(highestNoiseScore) ? highestNoiseScore.toFixed(3) : 'none'}.`)
  console.log(`MIN_SIMILARITY in retrieval.ts is ${MIN_SIMILARITY}${MIN_SIMILARITY === 0 ? ' (no minimum yet)' : ''}. A value between the two numbers above keeps the hits and drops the noise; write the numbers beside it.`)
  console.log(`The embedding call left one usage row (Find rules, ${find.usage.inputTokens} tokens in, ${find.seconds} seconds).`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
