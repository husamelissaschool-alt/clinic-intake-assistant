// NEW IN WEEK 6. This file did not exist before.
//
// What is searched for: the form's own facts, one query each. The nurse does not type a question;
// the form already asks it. Each medication, each allergy and the "anything else" box becomes one
// short text, and each text is embedded and compared with every passage of the clinic documents.
//
// What is left out of a query is a choice, and the reason is here beside it:
//   - the dose and the prescriber:  the documents hold no doses and no doctors' names, so those
//                                   words would only pull the vector toward nothing;
//   - the reason for the visit:     it is read by the model, not searched. A rule found by a
//                                   medication is applied using the whole form (Tom Whitfield's
//                                   warfarin finds the blood-thinner rule; his fall, in the reason,
//                                   is what makes it apply);
//   - the two "none" boxes:         "I take no medications" is a fact, not a search.
// Plain functions, tested on their own. The search detail on the card shows the exact text embedded.
import type { IntakeFormRow } from '../src/lib/types.ts'

/** One thing to search for, with the label the page shows beside the passages it found. */
export type Query = {
  /** What the page calls it: the medication's or allergy's name, or "Anything else". */
  label: string
  /** The text that is embedded. */
  text: string
  kind: 'medication' | 'allergy' | 'note'
}

/** The label of the note's query. */
export const NOTE_LABEL = 'Anything else'

/** The form's queries, in the order of the paper form: medications, allergies, the note. Empty when the form has nothing to search for. */
export function queriesFor(visit: IntakeFormRow): Query[] {
  const queries: Query[] = []
  for (const m of visit.medications) {
    if (!m.name.trim()) continue
    const text = [m.name, m.frequency, m.last_taken && `last taken ${m.last_taken}`].map((s) => s?.trim()).filter(Boolean).join(', ')
    queries.push({ label: m.name.trim(), text, kind: 'medication' })
  }
  for (const a of visit.allergies) {
    if (!a.name.trim()) continue
    const text = [a.name, a.reaction, a.severity].map((s) => s.trim()).filter(Boolean).join(', ')
    queries.push({ label: a.name.trim(), text, kind: 'allergy' })
  }
  const note = visit.notes.trim()
  if (note) queries.push({ label: NOTE_LABEL, text: note, kind: 'note' })
  return queries
}
