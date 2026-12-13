// NEW IN WEEK 8. This file did not exist before.
//
// The Scores panel: how good are the answers? It is for the class, not for the nurse, and it says so.
// It shows what the three scoring commands saved and starts nothing itself, because a run takes
// minutes and many calls. One rule holds for every row: a number stands beside the model it came from,
// the number of runs and the date. Without those three, nobody can repeat it.
import { useEffect, useState, type ReactNode } from 'react'
import type { JudgeQuestion, Scores, ScanScores } from '../../lib/types'
import { range, rangeOf } from '../../lib/ranges'
import { loadScores, type SavedScores } from './scores'

type Props = { onClose: () => void }

/** The rubric, in the words of the commands (QUESTIONS in server/judge.ts). */
const RUBRIC: [JudgeQuestion, string][] = [
  ['supported', 'Says only what the form says'],
  ['complete', 'Leaves out nothing important'],
  ['no_advice', 'Gives no advice or diagnosis'],
]

const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

export function ScoresPanel({ onClose }: Props) {
  const [saved, setSaved] = useState<SavedScores | null>(null)
  const [error, setError] = useState('')

  function refresh() {
    setError('')
    loadScores().then(setSaved).catch((e: Error) => setError(e.message))
  }
  useEffect(refresh, [])

  // The course's results and yours, under each other, for one part of the panel.
  const both = <K extends keyof Scores>(part: K): [string, NonNullable<Scores[K]>][] =>
    saved ? ([['The course', saved.course[part]], ['You', saved.own[part]]].filter(([, s]) => s) as [string, NonNullable<Scores[K]>][]) : []

  const scans = both('scans')
  const comparisons = both('comparison')
  const summaries = both('summaries')
  const judges = both('judge')
  const latest = scans[scans.length - 1]
  const disagreements = judges[judges.length - 1]?.[1].disagreements ?? []

  return (
    <div className="settings-backdrop" onClick={onClose}>
      {/* Clicks inside the panel must not close it, so they stop here. */}
      <section className="card settings usage scores" onClick={(e) => e.stopPropagation()} aria-label="Scores">
        <div className="card-head">
          <h2>Score the answers</h2>
          <span className="usage-actions">
            <button type="button" className="link dark" onClick={refresh}>Refresh</button>
            <button type="button" className="link dark" onClick={onClose}>Close</button>
          </span>
        </div>
        <p className="muted">
          For the class, not for the nurse. These numbers come from commands you run. This panel makes no model call.
        </p>
        {error && <p className="notice error">{error}</p>}

        {saved && (
          <>
            <Part title="Read the scan" command="npm run score-scans" about="Twelve scanned forms, 46 boxes each, compared with the typed records. Scored by code." empty={scans.length === 0}>
              <Table head={['Measured by', 'Boxes that match', 'Missed: the paper', 'Missed: the model', 'Model', 'Runs', 'Date']}>
                {scans.map(([who, s]) => <ScanRow key={who} first={who} s={s} />)}
              </Table>
              {latest && latest[1].misses.length > 0 && (
                <details>
                  <summary>Every miss in the last run ({latest[1].misses.length})</summary>
                  <Table head={['Patient', 'Box', 'The record says', 'Read as', 'Whose miss']}>
                    {latest[1].misses.map((m) => (
                      <tr key={m.patient + m.field}>
                        <td>{m.patient}</td><td>{m.field.replaceAll('_', ' ')}</td><td className="wrap">{m.record}</td><td className="wrap">{m.read}</td>
                        <td>{m.whose === 'paper' ? 'The paper' : 'The model'}</td>
                      </tr>
                    ))}
                  </Table>
                </details>
              )}
            </Part>

            <Part title="Two versions, one thing changed" command="npm run score-scans -- --compare severity" about="The same twelve scans, read by both versions." empty={comparisons.length === 0}>
              <Table head={['Version', 'Boxes that match', 'Missed: the paper', 'Missed: the model', 'Model', 'Runs', 'Date']}>
                {comparisons.flatMap(([who, c]) => [
                  <ScanRow key={`${who} before`} first={`${who}: as it is`} s={c.before} />,
                  <ScanRow key={`${who} after`} first={`${who}: ${c.change}`} s={c.after} />,
                ])}
              </Table>
            </Part>

            <Part title="Summarize intake" command="npm run score-summaries" about="How many summaries got a yes. The first three questions are answered by a second model, the judge. The last is counted by code." empty={summaries.length === 0}>
              <Table head={['Measured by', ...RUBRIC.map(([, words]) => words), 'Four lines', 'Written by', 'Judged by', 'Runs', 'Date']} wrapHead>
                {summaries.map(([who, s]) => (
                  <tr key={who}>
                    <td>{who}</td>
                    {RUBRIC.map(([q]) => (
                      <td key={q}>
                        <Score runs={s.runs.map((r) => ({ part: r.answers[q].yes, total: r.summaries }))} />
                        {s.runs.some((r) => r.answers[q].unusable > 0) && <small>{range(s.runs.map((r) => r.answers[q].unusable))} unusable</small>}
                      </td>
                    ))}
                    <td><Score runs={s.runs.map((r) => ({ part: r.fourLines, total: r.summaries }))} /></td>
                    <td>{s.model}</td><td>{s.judge}</td><td>{s.runs.length}</td><td>{day(s.at)}</td>
                  </tr>
                ))}
              </Table>
            </Part>

            <Part title="Can you trust the judge?" command="npm run check-judge" about="The judge reads summaries with a known mistake, and summaries that a person has scored." empty={judges.length === 0}>
              <Table head={['Measured by', 'Planted mistakes caught', 'Same answer as a person', 'Judge', 'Runs', 'Date']}>
                {judges.map(([who, s]) => (
                  <tr key={who}>
                    <td>{who}</td>
                    <td><Score runs={s.runs.map((r) => ({ part: r.caught, total: r.planted }))} /></td>
                    <td>{s.runs.every((r) => r.compared > 0) ? <Score runs={s.runs.map((r) => ({ part: r.same, total: r.compared }))} /> : 'Not yet checked against a person'}</td>
                    <td>{s.judge}</td><td>{s.runs.length}</td><td>{day(s.at)}</td>
                  </tr>
                ))}
              </Table>
              {disagreements.length > 0 && (
                <details>
                  <summary>Where the judge and the person disagree, in the last run ({disagreements.length})</summary>
                  <Table head={['Summary', 'Question', 'The judge', 'The person', "The judge's reason"]}>
                    {disagreements.map((d) => (
                      <tr key={d.patient + d.question}>
                        <td>{d.patient}</td><td>{RUBRIC.find(([q]) => q === d.question)?.[1]}</td><td>{d.judge}</td><td>{d.person}</td><td className="wrap">{d.reason}</td>
                      </tr>
                    ))}
                  </Table>
                </details>
              )}
            </Part>
          </>
        )}
      </section>
    </div>
  )
}

/** One block: what was scored, how, and the command that does it again. */
function Part({ title, command, about, empty, children }: { title: string; command: string; about: string; empty: boolean; children: ReactNode }) {
  return (
    <div className="scores-part">
      <h3>{title}</h3>
      <p className="muted">{about} Run <code>{command}</code></p>
      {empty ? <p className="notice">No results yet.</p> : children}
    </div>
  )
}

function Table({ head, children, wrapHead }: { head: string[]; children: ReactNode; wrapHead?: boolean }) {
  return (
    <div className="usage-scroll">
      <table className={wrapHead ? 'usage-table wrap-head' : 'usage-table'}>
        <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

/** A score over several runs. When a failed call makes the runs unequal, each run gets its own line. */
function Score({ runs }: { runs: { part: number; total: number }[] }) {
  return <>{rangeOf(runs).split(', ').map((line, i) => <span key={i} className="run">{line}</span>)}</>
}

/** One version of Read the scan as a row: the score, the paper's misses, the model's misses, and where the numbers are from. */
function ScanRow({ first, s }: { first: string; s: ScanScores }) {
  return (
    <tr>
      <td>{first}</td>
      <td><strong><Score runs={s.runs.map((r) => ({ part: r.matched, total: r.fields }))} /></strong></td>
      <td>{range(s.runs.map((r) => r.paper))}</td>
      <td>{range(s.runs.map((r) => r.model))}</td>
      <td>{s.model}</td><td>{s.runs.length}</td><td>{day(s.at)}</td>
    </tr>
  )
}
