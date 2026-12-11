// NEW IN WEEK 6. This file did not exist before.
//
// Retrieval in plain code. Given the vector of a query (one fact from the form) and the vectors of
// every stored passage, these functions say which passages are closest and which of them to send.
// Nothing here calls a model. The embedding call happened before (gemini.ts, through callModel.ts)
// and the model call happens after (rulesCheck.ts). This is the part in between, and it is
// arithmetic a loop can do over a few dozen passages in a few milliseconds. A vector database
// does the same thing for millions of passages; this is not that day.
//
// Three named numbers decide what is sent, written here with the reason beside each.

/** How many passages each query may send, at most. The Rules per query control in Settings changes it (1 to 3). */
export const RULES_PER_QUERY = 2

/**
 * How many rules a check may send in all, over every query of the form. Walter Osei's form has
 * five medications and a note; without a cap a long form could send more rules than form. The cap
 * keeps a check's cost near one form's worth of passages. A starting value: the demo notes show
 * what his check sends and costs.
 */
export const MAX_RULES_SENT = 8

/**
 * The lowest similarity a passage may have and still be sent. NOT YET MEASURED. The right value
 * comes from `npm run try-retrieval` with a saved key: the right passage's score on the test
 * queries and the best wrong passage's score on a query that should find nothing, and this number
 * goes between them. Until that run, 0 means "no minimum": the closest passages are sent whatever
 * their score, and the card's search detail shows the scores so a person can judge. Write the
 * measured numbers beside the value when it is set.
 */
export const MIN_SIMILARITY = 0

/** What select needs: the per-query cap and the minimum. The handler reads both from the constants and the setting. */
export type SelectLimits = { perQuery: number; minSimilarity: number }

/** A passage with its similarity to one query. */
export type Scored<T> = { passage: T; score: number }

/** A passage chosen for a check: its best similarity and the labels of the queries that found it. */
export type Found<T> = Scored<T> & { foundBy: string[] }

/**
 * Cosine similarity: the dot product of the two vectors over the product of their lengths. 1 when
 * they point the same way, 0 at a right angle, -1 when opposite. Written in full even though a
 * normalized vector would make the division unnecessary, because this is the measure the lecture
 * teaches and the code should show it. Two vectors of different sizes cannot be compared; the
 * index refuses to search before this is ever reached (documentIndex.ts).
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

/** Every passage with its similarity to the query, the closest first. */
export function rank<T extends { vector: number[] }>(query: number[], passages: T[]): Scored<T>[] {
  return passages.map((passage) => ({ passage, score: cosine(query, passage.vector) })).sort((x, y) => y.score - x.score)
}

/** The closest `perQuery` passages whose similarity is at least the minimum. Empty when none is. */
export function select<T>(ranked: Scored<T>[], limits: SelectLimits): Scored<T>[] {
  return ranked.filter((r) => r.score >= limits.minSimilarity).slice(0, limits.perQuery)
}

/**
 * The union over all the form's queries: each passage once, with its best score and the labels of
 * the queries that found it, the highest score first, at most `max` passages.
 */
export function merge<T extends { id: number }>(selections: { label: string; selected: Scored<T>[] }[], max: number): Found<T>[] {
  const byId = new Map<number, Found<T>>()
  for (const { label, selected } of selections) {
    for (const { passage, score } of selected) {
      const seen = byId.get(passage.id)
      if (!seen) byId.set(passage.id, { passage, score, foundBy: [label] })
      else {
        seen.score = Math.max(seen.score, score)
        if (!seen.foundBy.includes(label)) seen.foundBy.push(label)
      }
    }
  }
  return [...byId.values()].sort((x, y) => y.score - x.score).slice(0, max)
}
