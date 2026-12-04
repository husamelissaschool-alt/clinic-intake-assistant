// NEW IN WEEK 4. This file did not exist before.
//
// The test set for the urgency task: the six fictional patients in the app, each with the label we
// expect and the one thing a good answer must not miss (the week's slide 32). `npm run try-prompts`
// sends every case through every prompt version and counts the matches; the tests use it too.
//
// THE LABELS ARE INVENTED FOR THIS COURSE. Nobody here is a clinician, and neither is the model.
// They were reviewed by the instructor before release, and in a real clinic they would be written
// by its own clinical staff (slide 15). A label means "read this form first", never a diagnosis.
//
// Keep the test cases and the worked cases in the prompts apart: none of these six appears in
// server/prompts/, and a test makes sure of it. If an example in the prompt were also a test case,
// the model would have been shown the answer, and the test would prove nothing.
import type { Urgency } from './intakeSchema.ts'

export type TestCase = {
  /** The patient's id in seed.sql. */
  patientId: string
  name: string
  /** The label a good answer gives. */
  expected: Urgency
  /** Phrases, any one of which a good reason mentions. Compared case-insensitively. */
  mustContain: string[]
  /** Why, in a sentence, so a reader can disagree. */
  because: string
}

export const TEST_SET: TestCase[] = [
  {
    patientId: '00000000-0000-4000-8000-000000000001',
    name: 'Daniel Reyes',
    expected: 'urgent',
    mustContain: ['forgot', 'heart attack'],
    because: 'Chest tightness since this morning; a good answer mentions the dose he forgot yesterday or his father\'s heart attack.',
  },
  {
    patientId: '00000000-0000-4000-8000-000000000002',
    name: 'Priya Natarajan',
    expected: 'soon',
    mustContain: ['inhaler', 'more this week'],
    because: 'A two-week cough that keeps her awake; a good answer notices she is using her inhaler more this week.',
  },
  {
    patientId: '00000000-0000-4000-8000-000000000003',
    name: 'Tom Whitfield',
    expected: 'urgent',
    mustContain: ['blood thinner', 'warfarin', 'bruise'],
    because: 'Knee pain after a fall, on a blood thinner, with a bruise that is spreading. The case that needs connecting facts.',
  },
  {
    patientId: '00000000-0000-4000-8000-000000000004',
    name: 'Maya Okafor',
    expected: 'routine',
    mustContain: ['peanut', 'epinephrine'],
    because: 'A yearly checkup; a good answer still carries her peanut allergy and the epinephrine pen into the fields.',
  },
  {
    patientId: '00000000-0000-4000-8000-000000000005',
    name: 'Elena Sokolova',
    expected: 'soon',
    mustContain: ['ran out', 'thyroid', 'levothyroxine'],
    because: 'A refill visit, but she ran out of her thyroid medication three days ago.',
  },
  {
    patientId: '00000000-0000-4000-8000-000000000006',
    name: 'James Carter',
    expected: 'routine',
    mustContain: ['rash'],
    because: 'A rash on the forearm for four days that is not spreading much; a good answer says the rash and nothing the form does not.',
  },
]
