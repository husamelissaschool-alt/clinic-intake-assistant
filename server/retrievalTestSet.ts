// NEW IN WEEK 6. This file did not exist before.
//
// The test set for retrieval: for a line of a patient's form, the passage of the clinic documents
// that should come first. `npm run try-retrieval` embeds each line as the app does, ranks every
// stored passage, and reports where the expected one landed and with what score. It is how the
// numbers in retrieval.ts (MIN_SIMILARITY above all) get measured instead of guessed.
//
// THE EXPECTATIONS ARE THE INSTRUCTOR'S OWN. They say which section a reasonable reader would
// open for that line of the form; the model never sees them. A miss here is a finding about the
// query text, the splitting or the document, not a bug in the ranking arithmetic.
export type RetrievalCase = {
  /** The patient's record number; today's visit is the one searched. */
  recordNo: string
  name: string
  /** The label of the query, as rulesQueries.ts names it: the medication's or allergy's name, or "Anything else". */
  label: string
  /** The sections that count as a hit, any one of them. Empty when nothing in the documents should come close. */
  expected: { document: string; section: string }[]
  because: string
}

const POLICY = 'Front desk intake policy'
const REFERENCE = 'Medication and allergy reference for the front desk'

export const RETRIEVAL_SET: RetrievalCase[] = [
  { recordNo: '004-224', name: 'Grace Lindqvist', label: 'Penicillin', expected: [{ document: REFERENCE, section: 'The penicillin family' }], because: 'The allergy line names penicillin; the section is about that family.' },
  { recordNo: '004-224', name: 'Grace Lindqvist', label: 'Amoxicillin', expected: [{ document: REFERENCE, section: 'The penicillin family' }, { document: REFERENCE, section: 'Antibiotics started elsewhere' }], because: 'Amoxicillin is named in the penicillin section; the antibiotics section also fits a course started at urgent care.' },
  { recordNo: '004-227', name: 'Walter Osei', label: 'Anything else', expected: [{ document: POLICY, section: 'Missed doses and medication that ran out' }, { document: REFERENCE, section: 'Water pills and other medicines for the heart' }], because: 'The note says the water pill ran low and days were skipped.' },
  { recordNo: '004-227', name: 'Walter Osei', label: 'Furosemide', expected: [{ document: REFERENCE, section: 'Water pills and other medicines for the heart' }], because: 'Furosemide is the water pill the section names.' },
  { recordNo: '004-220', name: 'Tom Whitfield', label: 'Warfarin', expected: [{ document: REFERENCE, section: 'Blood thinners after a fall or injury' }], because: 'Warfarin is the first blood thinner the section names.' },
  { recordNo: '004-220', name: 'Tom Whitfield', label: 'Sulfa drugs', expected: [{ document: REFERENCE, section: 'Sulfa drugs' }], because: 'The allergy line and the section share their name.' },
  { recordNo: '004-221', name: 'Maya Okafor', label: 'Peanuts', expected: [{ document: REFERENCE, section: 'Severe allergies and epinephrine pens' }], because: 'A severe allergy with an epinephrine pen in the reaction.' },
  { recordNo: '004-225', name: 'Sofia Marchetti', label: 'Sumatriptan', expected: [{ document: REFERENCE, section: 'Pregnancy and medication questions' }, { document: POLICY, section: 'Pregnancy and breastfeeding on the form' }], because: 'The last-taken field says she stopped it when she found out she was pregnant.' },
  { recordNo: '004-219', name: 'Priya Natarajan', label: 'Albuterol inhaler', expected: [{ document: REFERENCE, section: 'Rescue inhalers used more than usual' }], because: 'A rescue inhaler on the medication list.' },
  { recordNo: '004-222', name: 'Elena Sokolova', label: 'Levothyroxine', expected: [{ document: REFERENCE, section: 'Thyroid medicines and refills' }, { document: POLICY, section: 'Missed doses and medication that ran out' }], because: 'A thyroid medicine whose last-taken field says it ran out.' },
  { recordNo: '004-226', name: 'Leo Brennan', label: "Children's acetaminophen 160 mg/5 mL", expected: [{ document: REFERENCE, section: "Children's medicines given at home" }, { document: POLICY, section: 'Children: who signs, and medicines given at home' }], because: 'A child\'s medicine given at home.' },
  { recordNo: '004-223', name: 'James Carter', label: 'Anything else', expected: [{ document: POLICY, section: 'Patients without insurance and cost questions' }], because: 'The note says there is no insurance and asks for the cost first.' },
  { recordNo: '004-229', name: 'Rosa Delgado', label: 'Anything else', expected: [{ document: POLICY, section: 'Patients who need an interpreter' }], because: 'The note, in Spanish, says a son can translate.' },
  { recordNo: '004-221', name: 'Maya Okafor', label: 'Vitamin D', expected: [], because: 'A vitamin taken daily: nothing in the documents is about it. Its best score is the noise floor MIN_SIMILARITY must sit above.' },
  { recordNo: '004-219', name: 'Priya Natarajan', label: 'Multivitamin', expected: [], because: 'The same: a line that should find nothing close.' },
]
