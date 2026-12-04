// NEW IN WEEK 4. This file did not exist before.
//
// The shape of a structured intake answer, written twice on purpose: once as a JSON schema, which
// is sent to the provider inside the request so the model is held to it, and once as a TypeScript
// type, which is what our code works with after the answer has been checked. They must agree, and
// a test makes sure they do.
//
// Every field except the two urgency fields has an honest way to be empty: its type allows null.
// A blank allergies section on the form becomes null, "not stated on the form", and never an empty
// list that would read as "no allergies". That is the lesson of the week's slide 29.

/** The three labels, in order of urgency. The schema's enum and the page's colors both come from here. */
export const LABELS = ['urgent', 'soon', 'routine'] as const
export type Urgency = (typeof LABELS)[number]

/** What a checked answer looks like to the rest of the server and to the page. */
export type IntakeAnswer = {
  reason_for_visit: string | null
  symptoms: string[] | null
  medications: { name: string; dose: string | null; note: string | null }[] | null
  allergies: { name: string; reaction: string | null }[] | null
  /** One sentence that quotes the form. Written before the label, so the label follows from it. */
  urgency_reason: string
  urgency: Urgency
}

/** A string that may also be null: the schema's way of saying "the form may not say". */
const nullableString = { type: ['string', 'null'] }

/**
 * The JSON schema sent in the request as `response_format.schema`. The field order here is the
 * order we want the model to write them in: the facts first, the reason, then the label last.
 */
export const INTAKE_SCHEMA = {
  type: 'object',
  properties: {
    reason_for_visit: { ...nullableString, description: "Why the patient came, close to the patient's own words. null if the form does not say." },
    symptoms: {
      type: ['array', 'null'],
      items: { type: 'string' },
      description: 'The symptom boxes the patient checked, copied exactly. null if the form does not say.',
    },
    medications: {
      type: ['array', 'null'],
      items: {
        type: 'object',
        properties: { name: { type: 'string' }, dose: nullableString, note: nullableString },
        required: ['name', 'dose', 'note'],
      },
      description: 'One entry per medication on the form. null if the form does not say.',
    },
    allergies: {
      type: ['array', 'null'],
      items: {
        type: 'object',
        properties: { name: { type: 'string' }, reaction: nullableString },
        required: ['name', 'reaction'],
      },
      description: 'One entry per allergy on the form. An empty list when the form says no known allergies. null when the section is blank.',
    },
    urgency_reason: { type: 'string', description: 'One sentence that quotes the form.' },
    urgency: { type: 'string', enum: [...LABELS] },
  },
  required: ['reason_for_visit', 'symptoms', 'medications', 'allergies', 'urgency_reason', 'urgency'],
}
