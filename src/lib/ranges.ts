// NEW IN WEEK 8. This file did not exist before.
//
// Several runs of one score, written as text. The commands and the Scores panel both use these, so a
// result reads the same in both places.

/** Several runs as one number, or as the lowest and the highest: "534", or "532 to 534". */
export function range(values: number[]): string {
  const low = Math.min(...values)
  const high = Math.max(...values)
  return low === high ? String(low) : `${low} to ${high}`
}

/**
 * Parts of a total over several runs: "532 to 534 of 552". A run in which a call failed has a smaller
 * total, and a range would hide that, so then each run is written out: "534 of 552, 488 of 506".
 */
export function rangeOf(runs: { part: number; total: number }[]): string {
  const sameTotal = runs.every((r) => r.total === runs[0].total)
  return sameTotal ? `${range(runs.map((r) => r.part))} of ${runs[0].total}` : runs.map((r) => `${r.part} of ${r.total}`).join(', ')
}
