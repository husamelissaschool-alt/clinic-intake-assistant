// NEW IN WEEK 6. This file did not exist before.
//
// The shape of a Check against clinic rules answer, written twice on purpose, as the Week 4 schema
// is: once as a JSON schema sent inside the request so the model is held to it, and once as a
// TypeScript type for our code. They must agree, and a test makes sure they do.
//
// An alert rests on two texts, and quotes both: the form (from_the_form) and the rule
// (from_the_rule). It names the rule it rests on as document and section, in the words the rule
// was sent with, so our code can check that the rule was really sent. An empty list of alerts is
// a good answer: the rules were read against the form and none applies.

/** The most alerts an answer may hold. A form with more than this needs a nurse, not a longer list. */
export const MAX_ALERTS = 6

/** Where a rule came from: the document's title and the section's heading, as the rule was sent. */
export type Source = { document: string; section: string }

/** One alert: what a rule says and why it applies to this form, resting on words copied from both. */
export type Alert = {
  /** One sentence in plain words: what the rule says the desk does, and what on this form makes it apply. Never advice of its own. */
  rule: string
  /** One to three passages copied exactly from the form. Our code checks that each is really there. */
  from_the_form: string[]
  /** One passage copied exactly from the rule's text. Our code checks that it is in the rule that was sent. */
  from_the_rule: string
  source: Source
}

export type RulesAnswer = { alerts: Alert[] }

/** The JSON schema sent in the request as `response_format.schema`. */
export const RULES_SCHEMA = {
  type: 'object',
  properties: {
    alerts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          rule: {
            type: 'string',
            description: 'One sentence in plain words: what the rule says the desk does, and what on this form makes it apply. Report the rule; add no advice, cause, diagnosis or dose of your own.',
          },
          from_the_form: {
            type: 'array',
            items: { type: 'string' },
            description: 'One to three passages copied exactly from the form, as written, so that each can be found in it.',
          },
          from_the_rule: {
            type: 'string',
            description: 'One passage copied exactly from the rule, as written, so that it can be found in it.',
          },
          source: {
            type: 'object',
            properties: {
              document: { type: 'string', description: 'The document attribute of the rule, copied exactly.' },
              section: { type: 'string', description: 'The section attribute of the rule, copied exactly.' },
            },
            required: ['document', 'section'],
          },
        },
        required: ['rule', 'from_the_form', 'from_the_rule', 'source'],
      },
      description: `The rules that plainly apply to this form, at most ${MAX_ALERTS}. An empty list when none of the rules given applies.`,
    },
  },
  required: ['alerts'],
}
