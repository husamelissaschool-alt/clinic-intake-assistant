// NEW IN WEEK 8. This file did not exist before.
//
// The second answer key: the boxes where the paper does not show what the record says. No model can
// read what is not on the page, so a score that blames the model for these would be unfair, and a
// score that leaves them out would hide work the nurse still has to do.
//
// This list was written by looking at the twelve scans, not at what a model answered. A key that is
// written from the model's mistakes excuses them. If you draw new scans, look at them and write this
// list again.
//
// `shows` is what a perfect reading of the paper gives after our own checks (readScanChecks.ts). The
// paper cuts every "How bad" to three letters. "Mod" is not one of the choices, so our code leaves
// that box empty and marks it for the nurse.

/** One box on one scan where the paper and the record differ. */
export type PaperNote = { recordNo: string; field: string; shows: unknown; why: string }

export const PAPER: PaperNote[] = [
  // How bad an allergy is, cut to three letters by the edge of the column.
  { recordNo: '004-218', field: 'allergies', shows: [{ name: 'Penicillin', reaction: 'Hives', severity: '' }], why: 'Moderate is cut to "Mod"' },
  {
    recordNo: '004-220', field: 'allergies', why: 'Moderate is cut to "Mod", and Mild to "Mil"',
    shows: [{ name: 'Sulfa drugs', reaction: 'Rash', severity: '' }, { name: 'Latex', reaction: 'Itching', severity: '' }],
  },
  { recordNo: '004-221', field: 'allergies', shows: [{ name: 'Peanuts', reaction: 'Lip swelling. I carry an epinephrine pen.', severity: '' }], why: 'Severe is cut to "Sev"' },
  { recordNo: '004-222', field: 'allergies', shows: [{ name: 'Codeine', reaction: 'Nausea', severity: '' }], why: 'Mild is cut to "Mil"' },
  { recordNo: '004-224', field: 'allergies', shows: [{ name: 'Penicillin', reaction: 'Hives as a child', severity: '' }], why: 'Moderate is cut to "Mod"' },
  { recordNo: '004-227', field: 'allergies', shows: [{ name: 'Contrast dye', reaction: 'Hives', severity: '' }], why: 'Moderate is cut to "Mod"' },
  { recordNo: '004-229', field: 'allergies', shows: [{ name: 'Ibuprofeno', reaction: 'Dolor de estómago', severity: '' }], why: 'Mild is cut to "Mil"' },
  // James Carter's page is cut off at the bottom, through the signature line.
  { recordNo: '004-223', field: 'signed_by', shows: '', why: 'the page is cut off above the two boxes' },
  { recordNo: '004-223', field: 'signed_at', shows: '', why: 'the page is cut off through the time' },
  // The record keeps a few words that the paper form has no box for, or has beside the box.
  { recordNo: '004-225', field: 'pregnancy', shows: 'Yes', why: 'the box says Yes; "22 weeks" is written beside it' },
  { recordNo: '004-226', field: 'signed_by', shows: 'Parent or guardian', why: 'the box does not say who; the signature does' },
  { recordNo: '004-227', field: 'blood_thinner', shows: 'Not sure', why: 'the box says Not sure; "I take aspirin" is written beside it' },
]
