// NEW IN WEEK 6. This file did not exist before.
//
// Index the clinic documents: read the two files in server/documents/clinic/, split them into
// sections, embed every section in one call with the saved key, and write the vectors to
// server/documents/clinic-index.json. Run once by the instructor; the file ships with the app.
// Run it again after editing a document. It needs the saved key and leaves one usage row.
//
// Run with:  npm run index-documents
import { embedModel } from './callModel.ts'
import { INDEX_PATH, writeIndex } from './clinicIndex.ts'
import { openDatabase, recordCall } from './db.ts'
import { EMBEDDING_DIMENSIONS, EMBEDDING_MODEL, embedTexts } from './gemini.ts'
import { DOCUMENTS_FOLDER, readDocuments } from './passages.ts'
import { getGeminiKey } from './settings.ts'

async function main() {
  const apiKey = getGeminiKey()
  if (!apiKey) {
    console.error('No Gemini key is saved. Open the app, add one in Settings, and run this again.')
    process.exit(1)
  }
  const passages = readDocuments()
  if (passages.length === 0) {
    console.error(`No documents to index: there is no .md file in ${DOCUMENTS_FOLDER}.`)
    process.exit(1)
  }
  const documents = new Set(passages.map((p) => p.document)).size
  console.log(`Embedding ${passages.length} sections of ${documents} documents with ${EMBEDDING_MODEL} at ${EMBEDDING_DIMENSIONS} numbers each.`)
  const db = openDatabase()
  const call = await embedModel(
    'Index documents',
    passages.map((p) => ({ text: p.text, title: `${p.document}, ${p.section}` })),
    'passage',
    { timeoutMs: 30_000, maxAttempts: 3, firstPauseMs: 1000, jitterMs: 500 },
    {
      apiKey, model: EMBEDDING_MODEL, record: (row) => recordCall(db, row),
      embed: (key, model, texts, kind, limits) => embedTexts({ apiKey: key, model, texts, kind, timeoutMs: limits.timeoutMs }),
    },
  )
  if (!call.ok) {
    console.error(`The documents could not be indexed: ${call.error}`)
    process.exit(1)
  }
  writeIndex({
    model: EMBEDDING_MODEL,
    dimensions: EMBEDDING_DIMENSIONS,
    indexedAt: new Date().toISOString(),
    passages: passages.map((p, i) => ({ ...p, vector: call.vectors[i] })),
  })
  console.log(`Done in ${call.seconds} seconds, ${call.usage.inputTokens} tokens in. Wrote ${INDEX_PATH}`)
  console.log('The running server picks the new file up by itself. Commit the file so students receive it.')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
