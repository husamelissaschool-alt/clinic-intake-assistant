// NEW IN WEEK 4. This file did not exist before.
//
// The shape of an Intake review answer, written twice on purpose: once as a JSON schema, which is
// sent to the provider inside the request so the model is held to it, and once as a TypeScript
// type, which is what our code works with after the answer has been checked. They must agree, and
// a test makes sure they do.
//
// The flags have two honest ways to be empty, and they are not the same. An empty list means the
// form was read and nothing on it needs flagging. null means the form does not say enough to
// review: the model read a form that was mostly blank and says so instead of guessing. The page
// shows the two differently. That is the lesson of the week's slide 29.

/** The three labels, in order of urgency. The schema's enum and the page's colors both come from here. */
export const LABELS = ['urgent', 'soon', 'routine'] as const
export type Urgency = (typeof LABELS)[number]

/** One thing the nurse should see before calling the patient in, with the words of the form it rests on. */
export type Flag = {
  /** One sentence: what on this form belongs together, in plain words. Never a diagnosis. */
  finding: string
  /** One to three passages copied exactly from the form. Our code checks that each one is really there. */
  from_the_form: string[]
}

/** What a checked answer looks like to the rest of the server and to the page. */
export type ReviewAnswer = {
  /** The flags, an empty list when there is nothing to flag, or null when the form is too blank to review. */
  flags: Flag[] | null
  /** One sentence that quotes the form. Written before the label, so the label follows from it. */
  urgency_reason: string
  urgency: Urgency
}

/**
 * The JSON schema sent in the request as `response_format.schema`. The field order here is the
 * order we want the model to write them in: the flags first, the reason, then the label last.
 */
export const REVIEW_SCHEMA = {
  type: 'object',
  properties: {
    flags: {
      type: ['array', 'null'],
      items: {
        type: 'object',
        properties: {
          finding: { type: 'string', description: 'One sentence: what on this form belongs together, in plain words. Not a diagnosis.' },
          from_the_form: {
            type: 'array',
            items: { type: 'string' },
            description: 'One to three passages copied exactly from the form, as written, so that each can be found in it.',
          },
        },
        required: ['finding', 'from_the_form'],
      },
      description:
        'What the nurse should see before calling the patient in, at most four. An empty list when nothing on the form needs flagging. null when the form is too blank to review.',
    },
    urgency_reason: { type: 'string', description: 'One sentence that quotes the form, written after the flags and before the label.' },
    urgency: { type: 'string', enum: [...LABELS] },
  },
  required: ['flags', 'urgency_reason', 'urgency'],
}
