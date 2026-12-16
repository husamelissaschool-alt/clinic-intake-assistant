// The shape of a patient and an intake form as they come from the server. The server reads them
// from SQLite (server/db.ts) and the page shows them (src/components/). Both sides import this
// file, so the two can never disagree about a field name.
//
// The intake form follows the paper form in public/paper/ section by section: Patient, Visit,
// Symptoms, History, Medications, Allergies, Habits and risk, Care, Anything else, the nurse's
// section and the sign-off. Everything the patient writes is kept as the patient wrote it.

/** One line of the medication table on the form. */
export type Medication = { name: string; dose: string; frequency: string; last_taken: string; prescribed_by: string }
/** One line of the allergy table. Severity is Mild, Moderate or Severe, in the patient's judgment. */
export type Allergy = { name: string; reaction: string; severity: string }
/** One line of the surgeries and hospital stays table. */
export type Surgery = { what: string; year: string }

/** The address block on the paper form. Every field may be empty: not every patient fills it in. */
export type Address = { street: string; city: string; state: string; zip: string }
export type EmergencyContact = { name: string; relation: string; phone: string }
export type Insurance = { company: string; plan: string; member_id: string; group_no: string }

/** One visit: the intake form the patient filled in that day, plus what the nurse wrote at the desk. */
export type IntakeFormRow = {
  id: number
  visit_date: string            // 2027-01-19
  arrived_at: string            // 09:42, written by the nurse when the patient checks in

  // Visit
  reason: string                // in the patient's words
  started: string
  better_worse: string          // what makes it better or worse
  pain_score: number | null     // 0 to 10, or null when the box was left blank
  fever_at_home: string

  // Symptoms: the labels of the boxes the patient checked (see SYMPTOMS in src/lib/formLists.ts)
  symptoms: string[]

  // History
  conditions: string[]          // checked boxes
  surgeries: Surgery[]
  family_history: string[]      // checked boxes

  // Medications
  medications: Medication[]
  no_medications: boolean       // the "I take no medications" box
  blood_thinner: string         // Yes, No, Not sure, or whatever the patient wrote

  // Allergies
  allergies: Allergy[]
  no_known_allergies: boolean   // the "No known allergies" box

  // Habits and risk
  tobacco: string               // Never, Former, Current
  alcohol: string               // None, Occasionally, Weekly, Daily
  pregnancy: string             // Does not apply, No, Yes, Breastfeeding, Not sure
  recent_travel: string
  exposure_ill: string          // contact with anyone ill in the last two weeks

  // Care
  preferred_times: string       // when the patient can come in

  // Anything else
  notes: string

  // Nurse section: vitals taken at the desk, kept as written ("128/82", "98%")
  temperature: string
  pulse: string
  blood_pressure: string
  oxygen: string
  nurse_note: string

  // Sign-off
  signed_by: string             // Patient, or Parent or guardian (and who)
  signed_at: string             // 09:51

  // The scanned paper form, if there is one: a file name the server resolves (see server/scans.ts).
  // "fixtures/..." ships with the app, "uploads/..." was uploaded through the page.
  scan_file: string | null
}

/** A patient and every visit they have had, newest first. */
export type PatientRow = {
  id: string
  record_no: string             // 004-218, given out by the clinic in order
  first_name: string
  middle_initial: string
  last_name: string
  date_of_birth: string         // 1968-03-14
  sex: string
  phone: string
  email: string
  language: string
  interpreter_needed: boolean
  address: Address
  emergency_contact: EmergencyContact
  insurance: Insurance | null   // null when the patient has none
  primary_care: string          // the patient's regular doctor, as written
  pharmacy: string
  preferred_contact: string     // Phone call, Text message, Email
  intake_forms: IntakeFormRow[]
}

/** What the screens use: one patient, with the newest visit ready to show and the rest behind it. */
export type Patient = Omit<PatientRow, 'intake_forms'> & {
  fullName: string
  initials: string
  age: number                   // on the day of the newest visit
  arrived: string               // 9:42 AM
  signed: string
  intake: IntakeFormRow         // the newest visit
  visits: IntakeFormRow[]       // every visit, newest first (intake is visits[0])
}

/**
 * What the page sends when the nurse saves a new patient: the patient, today's form, and the
 * scan if one was uploaded. The server gives the patient an id and a record number.
 */
export type NewPatient = {
  patient: Omit<PatientRow, 'id' | 'record_no' | 'intake_forms'>
  form: Omit<IntakeFormRow, 'id' | 'scan_file'>
  scan: { name: string; type: string; data: string } | null   // data is base64
}

// ── Week 7 ──────────────────────────────────────────────────────────────────────────────────────
/**
 * What the model read on a scanned form: every box the patient fills in, as one flat list, in the
 * order of the paper. It is a draft, not a record. The server checks it (server/readScanChecks.ts),
 * the page puts it in the New patient form, and nothing is saved until the nurse presses Save.
 */
export type ScanReading = {
  first_name: string; middle_initial: string; last_name: string
  date_of_birth: string; sex: string; phone: string; email: string; language: string; interpreter_needed: boolean
  street: string; city: string; state: string; zip: string
  emergency_name: string; emergency_relation: string; emergency_phone: string
  insurance_company: string; insurance_plan: string; insurance_member_id: string; insurance_group_no: string; no_insurance: boolean
  reason: string; started: string; better_worse: string; pain_score: number | null; fever_at_home: string
  symptoms: string[]; conditions: string[]; surgeries: Surgery[]; family_history: string[]
  no_medications: boolean; medications: Medication[]; blood_thinner: string
  no_known_allergies: boolean; allergies: Allergy[]
  tobacco: string; alcohol: string; pregnancy: string; recent_travel: string; exposure_ill: string
  primary_care: string; pharmacy: string; preferred_contact: string; preferred_times: string
  notes: string
  signed_by: string; signed_at: string
}

/** A box our code could not accept, and what to tell the nurse about it. `field` is a name above, or "allergies.0.severity". */
export type ScanMark = { field: string; message: string }
// ── end Week 7 ──────────────────────────────────────────────────────────────────────────────────

// ── Week 8 ──────────────────────────────────────────────────────────────────────────────────────
// What a scoring run saves and the Scores panel shows. Every score carries the model, the time and one
// entry per run, so no number can be shown without saying where it comes from.

/** What a run cost. A failed call is counted in `failed` and in nothing else. */
export type RunCost = { calls: number; failed: number; inputTokens: number; outputTokens: number; seconds: number }

/** One box that did not match, as text, and whose miss it is: the paper's or the model's. */
export type ScanMiss = { field: string; record: string; read: string; whose: 'paper' | 'model' }

/** Something a run could not score because its call failed, and the plain reason (December 16), so the window can say so and a rerun can send only these. `no` is a planted-mistake summary's place in the sample, because two can share a name. */
export type Skipped = { name: string; why: string; no?: number }

/** One run over the scans. `forms` is how many were scored; a form whose call failed is not one of them. */
export type ScanRun = { forms: number; fields: number; matched: number; paper: number; model: number; cost: RunCost; skipped?: Skipped[] }

/** The scans, scored one or more times. The misses are those of the last run. `version` (December 14) names the instructions the run used; left out, the original. */
export type ScanScores = { at: string; model: string; runs: ScanRun[]; misses: (ScanMiss & { patient: string })[]; version?: string }

/** Two versions on the same forms, with one thing changed. */
export type Comparison = { change: string; before: ScanScores; after: ScanScores }

/** The questions the judge answers about one summary. */
export type JudgeQuestion = 'supported' | 'complete' | 'no_advice'

/** How often an answer was yes, no, or not usable because it failed our checks. */
export type Tally = { yes: number; no: number; unusable: number }

/** One run over the summaries: written, judged, counted. */
export type SummaryRun = { summaries: number; fourLines: number; answers: Record<JudgeQuestion, Tally>; writing: RunCost; judging: RunCost; skipped?: Skipped[] }

export type SummaryScores = { at: string; model: string; judge: string; runs: SummaryRun[] }

/** One run of the judge over the saved sample: the planted mistakes it caught. (Since December 15 nothing is compared with a person.) */
export type JudgeRun = { caught: number; planted: number; unusable: number; cost: RunCost; skipped?: Skipped[] }

export type JudgeScores = { at: string; judge: string; runs: JudgeRun[] }

/** Everything the Scores panel can show. A part that was never run is missing. */
/** One saved scan run as a point on the panel's history line (December 14): when, with which instructions, and the score. */
export type RunPoint = { at: string; version?: string; matched: number; fields: number }

/**
 * `previousScans` (December 14): the scan run before the last one saved, so the panel can show the two side by side.
 * `history`: one point a saved scan run, in order, for the panel's run history line.
 * `byVersion`: the last full run saved under each version's name, for the before-and-after step.
 */
export type Scores = { scans?: ScanScores; comparison?: Comparison; summaries?: SummaryScores; judge?: JudgeScores; previousScans?: ScanScores; history?: RunPoint[]; byVersion?: Record<string, ScanScores> }
// ── end Week 8 ──────────────────────────────────────────────────────────────────────────────────
