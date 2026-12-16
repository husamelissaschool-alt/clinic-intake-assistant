// NEW IN WEEK 8 (December 14). This file did not exist before.
//
// A miss in the Scores panel names a box of the scan reading (ScanReading in src/lib/types.ts). The
// intake form shows the same facts in rows with other names: the reading's first_name, middle_initial
// and last_name are all the row "Name". This maps one to the other, so that clicking a miss can open
// the patient's form at the right row.
import { fieldAnchor } from '../../components/IntakeForm'

const ROW: Record<string, string> = {
  first_name: 'Name', middle_initial: 'Name', last_name: 'Name',
  date_of_birth: 'Date of birth · Sex', sex: 'Date of birth · Sex',
  phone: 'Phone · Email', email: 'Phone · Email',
  language: 'Language', interpreter_needed: 'Language',
  street: 'Address', city: 'Address', state: 'Address', zip: 'Address',
  emergency_name: 'Emergency contact', emergency_relation: 'Emergency contact', emergency_phone: 'Emergency contact',
  insurance_company: 'Insurance', insurance_plan: 'Insurance', insurance_member_id: 'Insurance', insurance_group_no: 'Insurance', no_insurance: 'Insurance',
  reason: 'Reason for visit', started: 'When it started', better_worse: 'Better or worse with', pain_score: 'Pain, 0 to 10', fever_at_home: 'Fever at home',
  symptoms: 'Boxes checked', conditions: 'Past conditions', surgeries: 'Surgeries and hospital stays', family_history: 'Family history',
  no_medications: 'Current medications', medications: 'Current medications', blood_thinner: 'Blood thinner',
  no_known_allergies: 'Allergies', allergies: 'Allergies',
  tobacco: 'Tobacco · Alcohol', alcohol: 'Tobacco · Alcohol', pregnancy: 'Pregnant or breastfeeding',
  recent_travel: 'Recent travel', exposure_ill: 'Contact with anyone ill',
  primary_care: 'Regular doctor', pharmacy: 'Pharmacy', preferred_contact: 'Prefers to be contacted by', preferred_times: 'Can come in',
  notes: "In the patient's words",
  signed_by: 'Signed', signed_at: 'Signed',
}

/** Every box of a reading, in the order the paper form asks for them (December 15, for the Scores box grid). */
export const READING_FIELDS = Object.keys(ROW)

/** The id of the form row that shows a reading field, or null for a field the form has no row for. */
export function missAnchor(field: string): string | null {
  const row = ROW[field]
  return row ? fieldAnchor(row) : null
}
