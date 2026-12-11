// NEW IN WEEK 6. This file did not exist before.
//
// The index of the clinic documents: one JSON file in the repository, server/documents/
// clinic-index.json, written once by `npm run index-documents` and read by the server. It holds
// every passage with its vector, and the name and size of the embedding model that made the
// vectors. Students receive the file with the app and never run the script; a student who edits
// a document runs it once with their own key.
//
// The one check that stays: vectors from two models, or two sizes, cannot be compared. If the
// file names another model than the constant in gemini.ts, the search is refused with a sentence
// instead of giving wrong answers quietly.
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { EMBEDDING_DIMENSIONS, EMBEDDING_MODEL } from './gemini.ts'
import type { Passage } from './passages.ts'

/** Where the index lives. Beside the documents it was made from, inside the repository. */
export const INDEX_PATH = join(dirname(fileURLToPath(import.meta.url)), 'documents', 'clinic-index.json')

/** A passage with its vector, as the file stores it. */
export type IndexedPassage = Passage & { vector: number[] }

/** What the file holds. */
export type IndexFile = {
  model: string
  dimensions: number
  indexedAt: string
  passages: IndexedPassage[]
}

/** The sentences the check shows when the index cannot be used. Kept here so the tests can quote them. */
export const INDEX_MESSAGES = {
  missing: 'The clinic documents are not indexed. Run npm run index-documents.',
  otherModel: 'The clinic documents were indexed with another model. Run npm run index-documents.',
  unreadable: 'The clinic documents index could not be read. Run npm run index-documents.',
}

export type LoadedIndex = { ok: true; index: IndexFile } | { ok: false; error: string }

/** Reads and checks the index file. Never throws. */
export function loadIndex(path: string = INDEX_PATH): LoadedIndex {
  if (!existsSync(path)) return { ok: false, error: INDEX_MESSAGES.missing }
  let data: IndexFile
  try {
    data = JSON.parse(readFileSync(path, 'utf8')) as IndexFile
  } catch {
    return { ok: false, error: INDEX_MESSAGES.unreadable }
  }
  if (!Array.isArray(data?.passages) || data.passages.length === 0) return { ok: false, error: INDEX_MESSAGES.unreadable }
  if (data.model !== EMBEDDING_MODEL || data.dimensions !== EMBEDDING_DIMENSIONS) return { ok: false, error: INDEX_MESSAGES.otherModel }
  if (data.passages.some((p) => !Array.isArray(p.vector) || p.vector.length !== data.dimensions)) return { ok: false, error: INDEX_MESSAGES.unreadable }
  return { ok: true, index: data }
}

/** Writes the index file, the numbers rounded to five decimals so the file stays small. */
export function writeIndex(index: IndexFile, path: string = INDEX_PATH): void {
  const rounded = { ...index, passages: index.passages.map((p) => ({ ...p, vector: p.vector.map((n) => Math.round(n * 1e5) / 1e5) })) }
  writeFileSync(path, JSON.stringify(rounded, null, 1) + '\n')
}

/**
 * The index for the running server: read once, and read again only when the file changed on
 * disk, so a fresh `npm run index-documents` is seen without a restart.
 */
export function indexReader(path: string = INDEX_PATH): () => LoadedIndex {
  let loaded: LoadedIndex | null = null
  let seen = -1
  return () => {
    const modified = existsSync(path) ? statSync(path).mtimeMs : -2
    if (!loaded || modified !== seen) {
      loaded = loadIndex(path)
      seen = modified
    }
    return loaded
  }
}
