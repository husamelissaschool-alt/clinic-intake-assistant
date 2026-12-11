// NEW IN WEEK 6. This file did not exist before.
//
// Indexing: the first of retrieval's two phases. Read every document in server/documents/clinic/,
// split it into passages (passages.ts), turn each new passage into a vector with the embedding
// model (through embedModel, so the call has a time limit, retries, a usage row and a plain
// message), and store the passages with their vectors in SQLite (db.ts). The second phase,
// finding the passages that match a form, is retrieval.ts and rulesCheck.ts.
//
// Three rules shape it:
//   - embed once:    a passage whose text is already stored for the current model is not sent
//                    again, so a second run after a small edit costs only the passages that changed.
//   - say its state: the page and the command read indexState() and say plainly whether the
//                    documents are indexed, with which model, and when. If the stored model is not
//                    the current one, the app says the documents need indexing again and does not
//                    search: vectors from two models cannot be compared.
//   - never silent:  a run that fails partway keeps what it finished, says how far it got, and the
//                    next run picks up the rest.
// The index is never built on start. It needs the student's key, so it runs when asked: the
// Index documents button in Settings, or `npm run index-documents`.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { embedModel, type CallFailure, type EmbedDeps, type EmbedLimits } from './callModel.ts'
import { addPassages, listPassages, removePassages, type NewPassage, type StoredPassage } from './db.ts'
import { EMBEDDING_DIMENSIONS, EMBEDDING_MODEL } from './gemini.ts'
import { DOCUMENTS_FOLDER, splitDocument, type Passage } from './passages.ts'

/**
 * How many passages travel in one embedding request. A starting value: Google's page states no
 * maximum for the batch endpoint, and no free-tier rate for embedding models, so the run paces
 * itself with a pause between batches and reports what it met.
 */
export const INDEX_BATCH = 8
/** The pause between batches, so a free-tier limit is not hit by a burst. */
export const INDEX_PAUSE_MS = 1000

/** The limits on every indexing call: one time limit per attempt and the Week 3 retry rules. */
export const INDEX_LIMITS: EmbedLimits = { timeoutMs: 20_000, maxAttempts: 3, firstPauseMs: 1000, jitterMs: 500 }

/** What the page and the command show about the index. */
export type IndexState =
  | { indexed: false }
  | {
      indexed: true
      documents: { document: string; passages: number }[]
      passages: number
      /** The model and size that made the stored vectors (the newest, when a run was interrupted mid-change). */
      model: string
      dimensions: number
      indexedAt: string
      /** False when any stored vector was made by a model or size other than the current constants. Then nothing is searched. */
      currentModel: boolean
    }

/** Reads the index's state from the stored passages. */
export function indexState(db: DatabaseSync): IndexState {
  return stateOf(listPassages(db))
}

export function stateOf(stored: StoredPassage[]): IndexState {
  if (stored.length === 0) return { indexed: false }
  const documents = new Map<string, number>()
  for (const p of stored) documents.set(p.document, (documents.get(p.document) ?? 0) + 1)
  const newest = stored.reduce((a, b) => (a.indexedAt >= b.indexedAt ? a : b))
  return {
    indexed: true,
    documents: [...documents].map(([document, passages]) => ({ document, passages })),
    passages: stored.length,
    model: newest.model,
    dimensions: newest.dimensions,
    indexedAt: newest.indexedAt,
    currentModel: stored.every((p) => p.model === EMBEDDING_MODEL && p.dimensions === EMBEDDING_DIMENSIONS),
  }
}

/** The sentence for an index that cannot be searched, or null when it can. The handler and the page both use it. */
export function cannotSearch(state: IndexState): string | null {
  if (!state.indexed) return 'The clinic documents are not indexed yet. Open Settings and click Index documents.'
  if (!state.currentModel) return 'The clinic documents were indexed with another model. Index them again in Settings.'
  return null
}

/** A short fingerprint of a passage's text, so a changed passage can be told from an unchanged one. */
export function textHash(text: string): string {
  return createHash('sha1').update(text).digest('hex').slice(0, 16)
}

/** What a finished run reports. */
export type IndexReport = {
  ok: true
  documents: number
  /** How many passages the documents hold now. */
  passages: number
  /** How many were sent to the embedding model in this run, and how many were already stored. */
  embedded: number
  unchanged: number
  /** How many stored passages were removed: gone from the documents, or made by another model. */
  removed: number
  batches: number
  inputTokens: number
  seconds: number
  model: string
  dimensions: number
}

/** A run that stopped: how far it got, and the plain message from the dependable call. */
export type IndexFailure = CallFailure & { embedded: number; of: number }

export type IndexDeps = {
  db: DatabaseSync
  apiKey: string
  embed: EmbedDeps['embed']
  record: EmbedDeps['record']
  /** Only the tests set these: another folder of documents, no real pause, no real retry wait. */
  folder?: string
  sleep?: (ms: number) => Promise<void>
  retry?: EmbedDeps['retry']
  now?: () => string
}

/** The sentences the page shows. Kept here so the tests can quote them. */
export const INDEX_MESSAGES = {
  noDocuments: (folder: string) => `No documents to index: there is no .md file in ${folder}.`,
  failed: (error: string, embedded: number, of: number) =>
    `The documents could not be indexed: ${error} ${embedded} of ${of} passages are indexed; run it again to finish.`,
}

/** Reads the documents and returns their passages, document by document, in file order. */
export function readDocuments(folder: string = DOCUMENTS_FOLDER): Passage[] {
  const files = readdirSync(folder).filter((f) => f.endsWith('.md')).sort()
  return files.flatMap((file) => splitDocument(readFileSync(join(folder, file), 'utf8')))
}

/**
 * Indexes the documents: embeds what is new, stores it, removes what is gone. Never throws. On a
 * failure the passages embedded so far are already stored, so the next run has less to do.
 */
export async function indexDocuments(deps: IndexDeps): Promise<IndexReport | IndexFailure> {
  const folder = deps.folder ?? DOCUMENTS_FOLDER
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  const started = performance.now()
  const passages = readDocuments(folder)
  if (passages.length === 0) return { ok: false, status: 400, error: INDEX_MESSAGES.noDocuments(folder), attempts: 0, embedded: 0, of: 0 }

  // What is already stored, keyed by everything that identifies a passage. A stored passage made
  // by another model or size never counts as "already there".
  const key = (p: { document: string; section: string; position: number; textHash: string }) => `${p.document}\u0000${p.section}\u0000${p.position}\u0000${p.textHash}`
  const wanted = passages.map((p) => ({ ...p, textHash: textHash(p.text) }))
  const wantedKeys = new Set(wanted.map(key))
  const stored = listPassages(deps.db)
  const current = (p: StoredPassage) => p.model === EMBEDDING_MODEL && p.dimensions === EMBEDDING_DIMENSIONS
  const keep = new Set(stored.filter((p) => current(p) && wantedKeys.has(key(p))).map(key))
  const stale = stored.filter((p) => !keep.has(key(p)) || !current(p)).map((p) => p.id)
  const toEmbed = wanted.filter((p) => !keep.has(key(p)))

  // Embed in batches, storing each batch as soon as it is back.
  let embedded = 0
  let batches = 0
  let inputTokens = 0
  for (let start = 0; start < toEmbed.length; start += INDEX_BATCH) {
    if (start > 0) await sleep(INDEX_PAUSE_MS)
    const batch = toEmbed.slice(start, start + INDEX_BATCH)
    const call = await embedModel(
      'Index documents',
      batch.map((p) => ({ text: p.text, title: `${p.document}, ${p.section}` })),
      'passage',
      INDEX_LIMITS,
      { apiKey: deps.apiKey, model: EMBEDDING_MODEL, embed: deps.embed, record: deps.record, retry: deps.retry },
    )
    if (!call.ok) {
      return { ...call, error: INDEX_MESSAGES.failed(call.error, embedded, toEmbed.length), embedded, of: toEmbed.length }
    }
    const at = deps.now?.() ?? new Date().toISOString()
    const rows: NewPassage[] = batch.map((p, i) => ({
      document: p.document, section: p.section, position: p.position, text: p.text, textHash: p.textHash,
      vector: call.vectors[i], model: EMBEDDING_MODEL, dimensions: EMBEDDING_DIMENSIONS, indexedAt: at,
    }))
    addPassages(deps.db, rows)
    embedded += batch.length
    batches++
    inputTokens += call.usage.inputTokens
  }

  // Only once everything new is stored are the stale rows removed, so an interrupted run never
  // leaves the index smaller than it was.
  const removed = removePassages(deps.db, stale)
  return {
    ok: true,
    documents: new Set(passages.map((p) => p.document)).size,
    passages: passages.length,
    embedded,
    unchanged: passages.length - embedded,
    removed,
    batches,
    inputTokens,
    seconds: Math.round((performance.now() - started) / 100) / 10,
    model: EMBEDDING_MODEL,
    dimensions: EMBEDDING_DIMENSIONS,
  }
}
