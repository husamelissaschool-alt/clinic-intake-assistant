// NEW IN WEEK 6. This file did not exist before.
//
// Retrieval in plain code. Given the vectors of a form's queries and the vectors of every passage
// of the clinic documents, say which passages are closest. Nothing here calls a model: the
// embedding call happened before (gemini.ts, through callModel.ts) and the model call happens
// after (rulesCheck.ts). This is the part in between, and it is arithmetic a loop does over a few
// dozen passages in a millisecond. A vector database does the same for millions; this is not that day.

/**
 * How many passages a check sends to the model: always the four closest over the whole form. A
 * fixed number, chosen for the demo. More passages means more that do not apply and a bigger
 * prompt; fewer means a rule that applies may be left out. The model is told the passages may not
 * all apply, and an empty list of alerts is a good answer.
 */
export const RULES_SENT = 4

/** A passage chosen for a check: its best similarity over the form's queries, and the labels of the queries that scored it highest. */
export type Found<T> = { passage: T; score: number; foundBy: string[] }

/**
 * Cosine similarity: the dot product of the two vectors over the product of their lengths. 1 when
 * they point the same way, 0 at a right angle, -1 when opposite. Written out in full, because this
 * is the measure the lecture teaches and the code should show it.
 */
export function cosine(a: number[], b: number[]): number {
  let dot = 0
  let lengthA = 0
  let lengthB = 0
  for (let i = 0; i < a.length && i < b.length; i++) {
    dot += a[i] * b[i]
    lengthA += a[i] * a[i]
    lengthB += b[i] * b[i]
  }
  if (lengthA === 0 || lengthB === 0) return 0
  return dot / (Math.sqrt(lengthA) * Math.sqrt(lengthB))
}

/**
 * The `max` passages closest to the form: each passage's score is its best similarity over all
 * the queries, and the passages come back highest first. `foundBy` names the query that gave a
 * passage its best score (and any other within a hair of it), so the card can say which line of
 * the form found the rule.
 */
export function topPassages<T extends { vector: number[] }>(
  queries: { label: string; vector: number[] }[],
  passages: T[],
  max: number = RULES_SENT,
): Found<T>[] {
  const scored = passages.map((passage) => {
    let score = -Infinity
    const byQuery = queries.map((q) => ({ label: q.label, score: cosine(q.vector, passage.vector) }))
    for (const q of byQuery) score = Math.max(score, q.score)
    const foundBy = byQuery.filter((q) => q.score >= score - 0.01).map((q) => q.label)
    return { passage, score, foundBy }
  })
  return scored.sort((x, y) => y.score - x.score).slice(0, max)
}
