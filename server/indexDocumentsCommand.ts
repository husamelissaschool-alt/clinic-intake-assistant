// NEW IN WEEK 6. This file did not exist before.
//
// Index the clinic documents from the command line: the same run as the Index documents button
// in Settings, for a student who wants to see the report in a terminal, or to index before the
// page is open. Needs the saved key.
//
// Run with:  npm run index-documents
import { openDatabase, recordCall } from './db.ts'
import { indexDocuments, indexState } from './documentIndex.ts'
import { embedTexts } from './gemini.ts'
import { DOCUMENTS_FOLDER } from './passages.ts'
import { getGeminiKey } from './settings.ts'

async function main() {
  const apiKey = getGeminiKey()
  if (!apiKey) {
    console.error('No Gemini key is saved. Open the app, add one in Settings, and run this again.')
    process.exit(1)
  }
  const db = openDatabase()
  const before = indexState(db)
  console.log(before.indexed ? `${before.passages} passages are indexed now (${before.model}, ${before.indexedAt}).` : 'Nothing is indexed yet.')
  console.log(`Reading ${DOCUMENTS_FOLDER}`)
  const result = await indexDocuments({
    db, apiKey,
    embed: (key, model, texts, kind, limits) => embedTexts({ apiKey: key, model, texts, kind, timeoutMs: limits.timeoutMs }),
    record: (row) => recordCall(db, row),
  })
  if (!result.ok) {
    console.error(result.error)
    process.exit(1)
  }
  console.log(`Done. ${result.passages} passages from ${result.documents} documents.`)
  console.log(`  embedded now: ${result.embedded} in ${result.batches} call(s), ${result.inputTokens} tokens in, ${result.seconds} seconds`)
  console.log(`  unchanged:    ${result.unchanged}`)
  console.log(`  removed:      ${result.removed}`)
  console.log(`  model:        ${result.model}, ${result.dimensions} numbers per vector`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
