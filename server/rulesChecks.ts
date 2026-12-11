// NEW IN WEEK 6. This file did not exist before.
//
// What our code does with a rules-check answer before a nurse sees any of it. The Week 4 checks,
// grown by one: an alert quotes two texts, the form and a rule, and names its source, so there are
// two places a quote must be found and one more thing to verify:
//   1. the shape:       the text parses as JSON and every field has its type (the schema asked; we check anyway)
//   2. the source:      the document and section the alert names are one of the rules that was sent
//   3. the form words:  every passage in from_the_form appears in the form text that was sent
//   4. the rule words:  from_the_rule appears in the text of the rule the alert names
//   5. the size:        one sentence, one to three form passages, at most MAX_ALERTS alerts
// Each alert is checked on its own. An alert that fails is shown marked; the sound ones beside it
// are shown plainly. That is a step past Week 4, where one failed check withheld the label for the
// whole answer: here one invented quote does not hide the alerts that rest on real words.
//
// What the checks cannot tell: whether the right rule was retrieved, or whether a rule that applies
// was missed. The search detail on the card and `npm run try-retrieval` are how a person judges that.
// Plain functions, no Express, no database, no model.
import { normalize, quotedPassages } from './reviewChecks.ts'
import { MAX_ALERTS, type Alert, type RulesAnswer, type Source } from './rulesSchema.ts'

/** A rule as it was sent to the model: what the source must match and where the rule's words must be found. */
export type SentRule = Source & { text: string }

/** An alert after the checks: `checked` false carries the clause that says what failed. */
export type CheckedAlert = Alert & { checked: boolean; reason?: string }

/** The first check. Returns the answer when the text has the right shape, otherwise null. */
export function parseShape(text: string): RulesAnswer | null {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return null
  }
  if (!isRecord(value) || !Array.isArray(value.alerts)) return null
  const isAlert = (a: unknown) =>
    isRecord(a) &&
    typeof a.rule === 'string' &&
    Array.isArray(a.from_the_form) && a.from_the_form.every((q) => typeof q === 'string') &&
    typeof a.from_the_rule === 'string' &&
    isRecord(a.source) && typeof a.source.document === 'string' && typeof a.source.section === 'string'
  return value.alerts.every(isAlert) ? (value as unknown as RulesAnswer) : null
}

/** Two sources are the same when document and section match after normalize(): case and spacing may differ, the words may not. */
export function sameSource(a: Source, b: Source): boolean {
  return normalize(a.document) === normalize(b.document) && normalize(a.section) === normalize(b.section)
}

/**
 * Checks 2 to 5 on one alert. Returns null when it passes, or a clause that finishes the sentence
 * "This alert could not be checked: it ...".
 */
export function checkAlert(alert: Alert, formText: string, rules: SentRule[]): string | null {
  const rule = rules.find((r) => sameSource(r, alert.source))
  if (!rule) return `names a rule that was not sent ("${alert.source.document}, ${alert.source.section}")`
  const form = normalize(formText)
  const ruleText = normalize(rule.text)
  if (alert.from_the_form.length === 0) return 'has no quote from the form'
  if (alert.from_the_form.length > 3) return 'has more than three quotes from the form'
  const notOnForm = alert.from_the_form.find((q) => !form.includes(normalize(q)))
  if (notOnForm !== undefined) return `quotes words that are not on the form ("${notOnForm}")`
  if (!normalize(alert.from_the_rule)) return 'has no quote from the rule'
  if (!ruleText.includes(normalize(alert.from_the_rule))) return `quotes words that are not in the rule ("${alert.from_the_rule}")`
  // Words the sentence itself puts in quotation marks must come from one of the two texts too.
  const stray = quotedPassages(alert.rule).find((q) => !form.includes(q) && !ruleText.includes(q))
  if (stray !== undefined) return `quotes words that are neither on the form nor in the rule ("${stray}")`
  if (alert.rule.trim().length === 0) return 'is empty'
  if (!oneSentence(alert.rule)) return 'is longer than one sentence'
  return null
}

/**
 * Checks every alert on its own. Alerts past MAX_ALERTS are dropped and `tooMany` says so, so the
 * card can tell the nurse the list was cut.
 */
export function checkAlerts(answer: RulesAnswer, formText: string, rules: SentRule[]): { alerts: CheckedAlert[]; tooMany: boolean } {
  const alerts = answer.alerts.slice(0, MAX_ALERTS).map((alert) => {
    const reason = checkAlert(alert, formText, rules)
    return reason ? { ...alert, checked: false, reason } : { ...alert, checked: true }
  })
  return { alerts, tooMany: answer.alerts.length > MAX_ALERTS }
}

/** One sentence: at most one sentence end outside quotation marks, and not absurdly long. The Week 4 rule. */
function oneSentence(s: string): boolean {
  const outsideQuotes = normalize(s).replace(/"[^"]*"/g, '""')
  return (outsideQuotes.match(/[.!?](\s|$)/g) ?? []).length <= 1 && s.length <= 400
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
