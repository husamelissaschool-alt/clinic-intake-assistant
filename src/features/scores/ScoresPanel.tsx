// NEW IN WEEK 8. This file did not exist before.
//
// The Scores panel: how good are the answers? It is for the class, not for the nurse, and it says so.
// It shows what the three scoring commands saved. Since December 14 one button, Run scoring again, runs
// the scan scoring once on the server (12 calls, about two minutes); the rest stays in the commands. One rule holds for every row: a number stands beside the model it came from,
// the number of runs and the date. Without those three, nobody can repeat it.
import { useRef, useEffect, useState, type ReactNode } from 'react'
import type { JudgeQuestion, Scores, ScanScores } from '../../lib/types'
import { range, rangeOf } from '../../lib/ranges'
import { loadProgress, loadScores, loadVersions, runScoring, type Progress, type SavedScores, type VersionText } from './scores'
import { READ_VERSIONS, readVersionName, type ReadVersionKey } from '../../lib/readVersions'
import { StepsView } from './StepsView'

// ── Week 8, December 14 ── Husam opened the panel on his work computer, saw four tables, and could
// not tell what he was looking at. By the end of the day the panel is five steps for the class
// (StepsView.tsx): what we score, the baseline, change the prompt, before and after, the judge. The
// tables are still here, behind DETAILS: set it to true and the full panel is back, unchanged. The
// rule above (model, runs, date beside every number) holds in that view; the steps leave them out on
// purpose.
const DETAILS: boolean = false
/** Where this browser keeps the width you dragged the window to. */
const WIDTH_KEY = 'scores-panel-width'

/** `onOpenMiss` (December 14): the page opens that patient's form at the box of the miss. */
type Props = { onClose: () => void; onOpenMiss?: (patient: string, field: string) => void; noKey?: boolean }

/** The rubric, in the words of the commands (QUESTIONS in server/judge.ts). */
const RUBRIC: [JudgeQuestion, string][] = [
  ['supported', 'Says only what the form says'],
  ['complete', 'Leaves out nothing important'],
  ['no_advice', 'Gives no advice or diagnosis'],
]

const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

export function ScoresPanel({ onClose, onOpenMiss, noKey }: Props) {
  const [saved, setSaved] = useState<SavedScores | null>(null)
  const [error, setError] = useState('')
  // ── Week 8, December 14: Run scoring again. While it runs the old numbers stay; a failure keeps them too.
  const [running, setRunning] = useState(false)
  const [version, setVersion] = useState<ReadVersionKey>('unclear') // step 3's dropdown; a version other than the original
  const picked = READ_VERSIONS.find((v) => v.key === version) ?? READ_VERSIONS[0]
  // ── Week 8, December 14 (night): the five-step view needs the prompt texts once, and the run's progress while it runs.
  const [versions, setVersions] = useState<VersionText[] | null>(null)
  const [progress, setProgress] = useState<Progress | null>(null)
  useEffect(() => {
    loadVersions().then(setVersions).catch(() => setVersions([]))
  }, [])
  useEffect(() => {
    if (!running) return
    setProgress(null)
    const poll = () => loadProgress().then(setProgress).catch(() => {})
    poll()
    const timer = setInterval(poll, 2500)
    return () => clearInterval(timer)
  }, [running])
  // ── Week 8, December 14: the width you drag the window to is kept in this browser, and used the next time it opens.
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = panel.current
    if (!el) return
    const kept = Number(localStorage.getItem(WIDTH_KEY))
    if (kept > 0) el.style.width = `${kept}px`
    const watch = new ResizeObserver(() => {
      if (el.style.width && el.offsetWidth > 0) localStorage.setItem(WIDTH_KEY, String(el.offsetWidth))
    })
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  // ── end Week 8, December 14
  function runAgain(which: ReadVersionKey = version) {
    setError('')
    setRunning(true)
    runScoring(which)
      .then(setSaved)
      .catch((e: Error) => setError(e.message))
      .finally(() => setRunning(false))
  }
  // ── end Week 8, December 14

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
      <section ref={panel} className={DETAILS ? "card settings usage scores" : "card settings usage scores simple"} onClick={(e) => e.stopPropagation()} aria-label="Scores">
        <div className="card-head">
          <h2>Score the answers</h2>
          <span className="usage-actions">
            <button type="button" className="link dark" onClick={onClose}>Close</button>
          </span>
        </div>
        {/* ── Week 8, December 14 (night): five steps for the class, one at a time. The old intro and the run section stay for DETAILS. */}
        {!DETAILS && error && <p className="notice error">{error}</p>}
        {!DETAILS && saved && (
          <StepsView saved={saved} version={version} setVersion={setVersion} running={running} progress={progress} run={runAgain} noKey={noKey} versions={versions} onOpenMiss={onOpenMiss} />
        )}
        {DETAILS && (
          <>
            {DETAILS ? (
              <p className="muted">
                For the class, not for the nurse. These numbers come from commands you run. This panel makes no model call.
              </p>
            ) : (
              <p className="muted">
                Scores for the class, not for the nurse: how well the app's AI read the forms, summarized them and
                judged the summaries. We ran the app's features on twelve
                patients whose right answers we already know, and counted how often the AI got it right. The numbers
                come from commands you run, or from the Run scoring again section below, which reads the twelve scans once
                more with your key and the instructions you pick there; the nurse's own Read the scan button always uses the
                original. Opening this window makes no model call. Drag the corner at the bottom right to make it wider or
                narrower.
              </p>
            )}
            {error && <p className="notice error">{error}</p>}

            {/* ── Week 8, December 14: its own section. Pick the instructions, read the sentence on what they change, run. ── */}
            <div className="scores-part scores-run">
              <h3>Run scoring again</h3>
              <div className="scores-run-row">
                <label className="scores-version">
                  Instructions
                  <select value={version} disabled={running || noKey} onChange={(e) => setVersion(e.target.value as ReadVersionKey)}>
                    {READ_VERSIONS.map((v) => <option key={v.key} value={v.key}>{v.name}</option>)}
                  </select>
                </label>
                <button type="button" className="primary small" disabled={running || noKey} title={noKey ? 'Add a Gemini key in Settings first' : undefined} onClick={() => runAgain()}>
                  {running ? 'Scoring…' : 'Run scoring again'}
                </button>
              </div>
              {/* What the picked version changes, in one sentence; it follows the choice. */}
              <p className="scores-version-about"><strong>{picked.name}</strong>: {picked.about}</p>
              {running && <p className="notice">Scoring… the app is reading the twelve scans again with the {readVersionName(version)} instructions and your key, 12 calls to Google, about two minutes. The numbers below are the last saved ones until it finishes.</p>}
              {noKey && !running && <p className="muted">Run scoring again needs a Gemini key. Add one in Settings first.</p>}
            </div>
          </>
        )}


        {saved && DETAILS && (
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
