// NEW IN WEEK 6. This file did not exist before.
//
// The browser side of the clinic documents' index: what state it is in, and a request to build it.
// Both talk to our own server. The documents themselves never come to the page; a passage does,
// one at a time, when the nurse opens a source (rules.ts).

/** What the server says about the index. */
export type IndexState =
  | { indexed: false }
  | { indexed: true; documents: { document: string; passages: number }[]; passages: number; model: string; dimensions: number; indexedAt: string; currentModel: boolean }

export type DocumentsInfo = { state: IndexState; embeddingModel: string; dimensions: number }

/** What one indexing run reports. */
export type IndexReport = {
  documents: number
  passages: number
  embedded: number
  unchanged: number
  removed: number
  batches: number
  inputTokens: number
  seconds: number
  model: string
  dimensions: number
}

export async function loadDocuments(): Promise<DocumentsInfo> {
  const response = await fetch('/api/documents')
  if (!response.ok) throw new Error('Could not load the state of the clinic documents.')
  return (await response.json()) as DocumentsInfo
}

/** Asks the server to index the documents with the saved key. Throws the server's sentence on failure. */
export async function indexDocuments(): Promise<{ report: IndexReport; state: IndexState }> {
  let response: Response
  try {
    response = await fetch('/api/documents/index', { method: 'POST' })
  } catch {
    throw new Error('Could not reach the server. Is npm run dev still running?')
  }
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Error(typeof data?.error === 'string' ? data.error : 'The documents could not be indexed.')
  return data as { report: IndexReport; state: IndexState }
}
