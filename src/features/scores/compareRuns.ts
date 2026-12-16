// NEW IN WEEK 8 (December 16). This file did not exist before. Plain functions, so the server tests can load it.
//
// Can a run be trusted, and is a comparison fair? When Google is busy, a form can be skipped. A run that
// read 10 forms has fewer boxes than a run that read 12, so its total looks like a big drop, and the boxes
// of a skipped form look fixed, though nobody read them. So: say which forms a run missed, and compare two
// runs only on the forms both of them read.
import type { ScanMiss, ScanScores, Skipped } from '../../lib/types.ts'

type Miss = ScanMiss & { patient: string }

/** The run the saved misses belong to: the last one. */
const lastRun = (s: ScanScores) => s.runs[s.runs.length - 1]

/** The forms a run did not read. `named` is false for a run saved before December 16, which kept only their number. */
export function missedForms(s: ScanScores): { count: number; total: number; skipped: Skipped[]; named: boolean } {
  const run = lastRun(s)
  const skipped = run.skipped ?? []
  // A run that kept its list says it all, also after a rerun. An older run kept only its calls: one a form, answered or not.
  const total = run.skipped ? run.forms + skipped.length : run.cost.calls
  const count = total - run.forms
  return { count, total, skipped, named: skipped.length === count }
}

/** Two runs on the forms both of them read. Null when we do not know which forms were skipped, because then no comparison is fair. */
export function compareRuns(before: ScanScores, after: ScanScores) {
  const [b, a] = [missedForms(before), missedForms(after)]
  if (!b.named || !a.named) return null
  const left = new Set([...b.skipped, ...a.skipped].map((s) => s.name))
  const run = lastRun(before)
  const forms = b.total - left.size
  const boxes = run.forms ? forms * (run.fields / run.forms) : 0
  const key = (m: Miss) => `${m.patient}|${m.field}`
  const wrongBefore = before.misses.filter((m) => !left.has(m.patient))
  const wrongAfter = after.misses.filter((m) => !left.has(m.patient))
  const inBefore = new Set(wrongBefore.map(key))
  const inAfter = new Set(wrongAfter.map(key))
  return {
    forms, boxes,
    before: boxes - wrongBefore.length,
    after: boxes - wrongAfter.length,
    fixed: wrongBefore.filter((m) => !inAfter.has(key(m))),
    broke: wrongAfter.filter((m) => !inBefore.has(key(m))),
  }
}

/** "Walter Osei and James Carter" */
export const nameList = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)

/** The skipped ones, gathered under each reason. The advice to wait is left out: the window says it once, beside the button. */
export function byReason(skipped: Skipped[]): { why: string; names: string[] }[] {
  const groups = new Map<string, string[]>()
  for (const s of skipped) {
    const why = s.why.replace(' Wait a minute and try again.', '')
    groups.set(why, [...(groups.get(why) ?? []), s.name])
  }
  return [...groups].map(([why, names]) => ({ why, names }))
}
