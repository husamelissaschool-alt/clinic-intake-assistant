// NEW IN WEEK 7. This file did not exist before.
//
// The shape of a Read the scan answer: every box the patient fills in on the paper form, as one
// flat JSON object. The Week 4 schema held a few sentences; this one holds a whole form, so it is
// put together from four small helpers and the lists of printed boxes in src/lib/formLists.ts.
//
// One rule decides each field's type, and it is the lesson of the week:
//   - where the paper has printed boxes, the field is a fixed choice. The patient could only tick
//     one of those, so the model may only answer one of those.
//   - where the paper has handwriting, the field is plain text. The patient could write anything,
//     and a fixed list would force the model to turn "I cannot read this" into one of the choices.
// "How bad" in the allergy table is handwriting, although only three answers make sense. With a
// fixed choice, the model read a cut-off "Mil" as "Mild" and nobody could tell. As text it answers
// "Mil", and our code (readScanChecks.ts) can see that "Mil" is not one of the three.
//
// What is NOT in the schema: the nurse's section. The model cannot fill in a box it has no field for.
import {
  ALCOHOL_OPTIONS, CONDITIONS, CONTACT_OPTIONS, FAMILY_HISTORY, PREGNANCY_OPTIONS, SEX_OPTIONS,
  SIGNED_BY_OPTIONS, SYMPTOMS, TOBACCO_OPTIONS, YES_NO_OPTIONS,
} from '../src/lib/formLists.ts'

/** Handwriting. A box left blank is an empty string. */
const text = { type: 'string' }
/** One printed box that is ticked or not. */
const ticked = { type: 'boolean' }
/** A row of printed boxes with one answer. The empty string means that none was ticked. */
const oneOf = (options: string[]) => ({ type: 'string', enum: [...options, ''] })
/** A grid of printed boxes with any number of answers: the labels that are ticked. */
const anyOf = (options: string[]) => ({ type: 'array', items: { type: 'string', enum: options } })
/** A small table: a list with one object per line the patient wrote. */
const lines = (...columns: string[]) => ({
  type: 'array',
  items: { type: 'object', properties: Object.fromEntries(columns.map((c) => [c, text])), required: columns },
})

/** The fields, in the order of the paper form. The names are the ones ScanReading uses (src/lib/types.ts). */
const fields = {
  first_name: text, middle_initial: text, last_name: text,
  date_of_birth: { type: 'string', description: 'As written: month / day / year' }, // code turns it into YYYY-MM-DD
  sex: oneOf(SEX_OPTIONS), phone: text, email: text, language: text, interpreter_needed: ticked,
  street: text, city: text, state: text, zip: text,
  emergency_name: text, emergency_relation: text, emergency_phone: text,
  insurance_company: text, insurance_plan: text, insurance_member_id: text, insurance_group_no: text, no_insurance: ticked,
  reason: text, started: text, better_worse: text, pain_score: { type: ['integer', 'null'] }, fever_at_home: text,
  symptoms: anyOf(SYMPTOMS), conditions: anyOf(CONDITIONS), surgeries: lines('what', 'year'), family_history: anyOf(FAMILY_HISTORY),
  no_medications: ticked, medications: lines('name', 'dose', 'frequency', 'last_taken', 'prescribed_by'), blood_thinner: oneOf(YES_NO_OPTIONS),
  no_known_allergies: ticked, allergies: lines('name', 'reaction', 'severity'), // severity is handwriting: see the top of the file
  tobacco: oneOf(TOBACCO_OPTIONS), alcohol: oneOf(ALCOHOL_OPTIONS), pregnancy: oneOf(PREGNANCY_OPTIONS),
  recent_travel: text, exposure_ill: text,
  primary_care: text, pharmacy: text, preferred_contact: oneOf(CONTACT_OPTIONS), preferred_times: text,
  notes: text,
  signed_by: oneOf(SIGNED_BY_OPTIONS), signed_at: { type: 'string', description: 'HH:MM, 24-hour' },
}

/** The JSON schema sent in the request. Every field is required, so a blank box comes back as a blank and not as a gap. */
export const READ_SCAN_SCHEMA = { type: 'object', properties: fields, required: Object.keys(fields) }
