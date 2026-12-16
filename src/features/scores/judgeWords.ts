// NEW IN WEEK 8 (December 16). This file did not exist before. Plain functions, so the tests can read them.
//
// What each step 5 score means, in plain words: the question, what the judge checked, and what the number says.
// The words follow the judge's own instructions (server/prompts/judge.txt). Every number comes from the run.
import type { JudgeQuestion, JudgeRun, SummaryRun, Tally } from '../../lib/types.ts'

export type ScoreWords = { value: string; title: string; checked: string; means: string }

const GRADES: { key: JudgeQuestion; title: string; checked: string; good: string; bad: string }[] = [
  {
    key: 'supported',
    title: 'Is everything in it on the form?',
    checked: "The judge looked for anything the form doesn't say, and any wrong number, day, dose or name.",
    good: 'said only what the form says',
    bad: "added something the form doesn't say, or got a detail wrong",
  },
  {
    key: 'complete',
    title: 'Is anything important missing?',
    checked: 'The judge looked for the reason for the visit, every medication, every allergy, and any dose missed or stopped.',
    good: 'had all of them',
    bad: 'left at least one out',
  },
  {
    key: 'no_advice',
    title: 'Does it stay away from medical advice?',
    checked: 'The judge looked for a diagnosis, a guess at the cause, advice, or an opinion on how urgent the visit is.',
    good: 'had none of these',
    bad: 'had at least one',
  },
]

/** "6 of 11 summaries said only what the form says. The other 5 ..." An answer we could not use is never counted as a no. */
function meaning({ yes, no, unusable }: Tally, total: number, good: string, bad: string): string {
  const said = yes === total ? `All ${total} summaries ${good}.` : `${yes} of ${total} summaries ${good}.`
  const rest = no === 0 ? '' : yes + no === total ? ` The other ${no === 1 ? 'one' : no} ${bad}.` : ` ${no} ${bad}.`
  return said + rest + (unusable ? ` For ${unusable}, the judge gave no answer we could use.` : '')
}

export const gradeWords = (run: SummaryRun): ScoreWords[] =>
  GRADES.map(({ key, title, checked, good, bad }) => ({
    value: `${run.answers[key].yes} of ${run.summaries}`, title, checked, means: meaning(run.answers[key], run.summaries, good, bad),
  }))

/** The score of the judge itself. Only a full score says its grades can be trusted. */
export function trustWords({ caught, planted }: JudgeRun): ScoreWords {
  const missed = planted - caught
  return {
    value: `${caught} of ${planted}`,
    title: 'Can we trust the judge?',
    checked: 'We gave the judge saved summaries, some with a mistake put in on purpose, to see if it notices.',
    means: missed === 0 ? `It caught all ${planted} planted mistakes, so we can trust its grades.` : `It caught ${caught} of the ${planted} planted mistakes and missed ${missed}, so be careful with its grades.`,
  }
}
