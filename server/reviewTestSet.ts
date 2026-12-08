// NEW IN WEEK 4. This file did not exist before.
//
// The test set for the review task: the twelve patients in the app, each with the label we expect,
// what the flags should be, and the one thing a good answer must not miss (the week's slide 32).
// `npm run try-prompts` sends every case through every prompt version and counts the matches; the
// tests use it too.
//
// THE LABELS ARE INVENTED FOR THIS COURSE. Nobody here is a clinician, and neither is the model.
// They were reviewed by the instructor before release, and in a real clinic they would be written
// by its own clinical staff (slide 15). A label means "read this form first", never a diagnosis.
//
// Keep the test cases and the worked cases in the prompts apart: none of these twelve appears in
// server/prompts/, and a test makes sure of it. If an example in the prompt were also a test case,
// the model would have been shown the answer, and the test would prove nothing.
import type { Urgency } from './reviewSchema.ts'

export type TestCase = {
  /** The patient's record number, as the page shows it. Today's visit is the one reviewed. */
  recordNo: string
  name: string
  /** The label a good answer gives. */
  expected: Urgency
  /** What the flags should be: at least one ('some'), an empty list ('none'), or null ('null': not enough on the form). */
  flags: 'some' | 'none' | 'null'
  /** Phrases, any one of which a good answer mentions, in a flag or in the reason. Compared case-insensitively. */
  mustContain: string[]
  /** Why, in a sentence, so a reader can disagree. */
  because: string
}

export const TEST_SET: TestCase[] = [
  {
    recordNo: '004-218', name: 'Daniel Reyes', expected: 'urgent', flags: 'some',
    mustContain: ['forgot', 'heart attack'],
    because: 'Chest tightness since this morning, worse on the stairs; the form also says he forgot his blood pressure pill yesterday and that his father had a heart attack at 61.',
  },
  {
    recordNo: '004-219', name: 'Priya Natarajan', expected: 'soon', flags: 'some',
    mustContain: ['inhaler', 'four times'],
    because: 'A two-week cough that keeps her awake, and she is using the inhaler more this week, about four times a day.',
  },
  {
    recordNo: '004-220', name: 'Tom Whitfield', expected: 'urgent', flags: 'some',
    mustContain: ['warfarin', 'blood thinner', 'bruise'],
    because: 'A fall on Sunday, a bruise spreading since yesterday, and warfarin on the medication list: the case where two facts belong together.',
  },
  {
    recordNo: '004-221', name: 'Maya Okafor', expected: 'routine', flags: 'none',
    mustContain: ['checkup', 'health form'],
    because: 'A yearly checkup with a job health form to sign; nothing on the form belongs together in a way the nurse must see first.',
  },
  {
    recordNo: '004-222', name: 'Elena Sokolova', expected: 'soon', flags: 'some',
    mustContain: ['ran out', 'levothyroxine', 'thyroid'],
    because: 'A refill visit, but she ran out of the thyroid pill three days ago.',
  },
  {
    recordNo: '004-223', name: 'James Carter', expected: 'routine', flags: 'none',
    mustContain: ['rash'],
    because: 'A rash on the forearm for four days that is not spreading much; a good answer says so and nothing the form does not.',
  },
  {
    recordNo: '004-224', name: 'Grace Lindqvist', expected: 'urgent', flags: 'some',
    mustContain: ['penicillin', 'amoxicillin'],
    because: 'Itchy all over with red bumps since last night, amoxicillin from urgent care on the medication list, and a penicillin allergy on the same form.',
  },
  {
    recordNo: '004-225', name: 'Sofia Marchetti', expected: 'urgent', flags: 'some',
    mustContain: ['pregnant', '22 weeks', '146/92'],
    because: 'A bad headache with nausea at 22 weeks pregnant, and a blood pressure of 146/92 taken at the desk.',
  },
  {
    recordNo: '004-226', name: 'Leo Brennan', expected: 'soon', flags: 'some',
    mustContain: ['fever', 'ear'],
    because: 'A child pulling at his ear since Sunday with a fever of 101.6 at bedtime, and ear tubes in the past.',
  },
  {
    recordNo: '004-227', name: 'Walter Osei', expected: 'urgent', flags: 'some',
    mustContain: ['furosemide', 'water pill', 'pillows', '93%'],
    because: 'Swollen ankles, short of breath lying flat, three pillows, skipped days of the water pill, six pounds gained, and oxygen 93% at the desk.',
  },
  {
    recordNo: '004-228', name: 'Kevin Doyle', expected: 'soon', flags: 'null',
    mustContain: ['blank', 'does not say', 'back pain'],
    because: 'Back pain, "a while", and almost nothing else: the form is too blank to review, and the honest answer says so instead of guessing.',
  },
  {
    recordNo: '004-229', name: 'Rosa Delgado', expected: 'urgent', flags: 'some',
    mustContain: ['mano', 'numbness', '172/104', 'losart'],
    because: 'A strong headache for three days with dizziness and a hand that went numb this morning, written in Spanish; the blood pressure pill was last taken two days ago and the desk measured 172/104.',
  },
]
