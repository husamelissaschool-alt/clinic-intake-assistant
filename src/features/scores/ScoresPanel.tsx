// NEW IN WEEK 8. This file did not exist before.
//
// The Scores panel: how good are the answers? It is for the class, not for the nurse, and it says so.
// It shows what the three scoring commands saved. Since December 14 one button, Run scoring again, runs
// the scan scoring once on the server (12 calls, about two minutes); the rest stays in the commands. One rule holds for every row: a number stands beside the model it came from,
// the number of runs and the date. Without those three, nobody can repeat it.
import { useRef, useEffect, useState, type ReactNode } from 'react'
import type { RunPoint, JudgeQuestion, Scores, ScanScores } from '../../lib/types'
import { range, rangeOf } from '../../lib/ranges'
import { loadScores, runScoring, type SavedScores } from './scores'
import { READ_VERSIONS, readVersionName, type ReadVersionKey } from '../../lib/readVersions'
import { MissesByField, RunHistory, type MissSeries } from './ScanGraphs'

// ── Week 8, December 14 ── the simple view. Husam opened the panel on his work computer, saw four
// tables, and could not tell what he was looking at. So each part now shows one number and one
// plain sentence. The tables are still here, behind DETAILS: set it to true and the full panel is
// back, unchanged. The rule above (model, runs, date beside every number) holds in that view; the
// simple view leaves them out on purpose.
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
  const [version, setVersion] = useState<ReadVersionKey>('original') // the dropdown; the original every time the panel opens
  const picked = READ_VERSIONS.find((v) => v.key === version) ?? READ_VERSIONS[0]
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
  function runAgain() {
    setError('')
    setRunning(true)
    runScoring(version)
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
            <button type="button" className="primary small" disabled={running || noKey} title={noKey ? 'Add a Gemini key in Settings first' : undefined} onClick={runAgain}>
              {running ? 'Scoring…' : 'Run scoring again'}
            </button>
          </div>
          {/* What the picked version changes, in one sentence; it follows the choice. */}
          <p className="scores-version-about"><strong>{picked.name}</strong>: {picked.about}</p>
          {running && <p className="notice">Scoring… the app is reading the twelve scans again with the {readVersionName(version)} instructions and your key, 12 calls to Google, about two minutes. The numbers below are the last saved ones until it finishes.</p>}
          {noKey && !running && <p className="muted">Run scoring again needs a Gemini key. Add one in Settings first.</p>}
        </div>

        {/* ── Week 8, December 14: the simple view. One number and one sentence a part. ── */}
        {saved && !DETAILS && <Simple previous={saved.own.previousScans} history={saved.own.history} scans={scans} comparisons={comparisons} summaries={summaries} judges={judges} onOpenMiss={onOpenMiss} />}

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

// ── Week 8, December 14 ── the simple view.

type Scored<K extends keyof Scores> = [string, NonNullable<Scores[K]>][]

/** The simple view: for each part, one headline number and a few plain sentences on what was done and what it means. */
function Simple({ scans, comparisons, summaries, judges, previous, history, onOpenMiss }: { scans: Scored<'scans'>; comparisons: Scored<'comparison'>; summaries: Scored<'summaries'>; judges: Scored<'judge'>; previous?: ScanScores; history?: RunPoint[]; onOpenMiss?: (patient: string, field: string) => void }) {
  const matched = (s: ScanScores) => fullRun(s.runs.map((r) => ({ part: r.matched, total: r.fields, paper: r.paper, model: r.model })))
  // The sentences describe the course's numbers, the first entry; a student's own stand beside them in the headline.
  const scan = scans[0] && matched(scans[0][1])
  const pair = comparisons[0] && { change: comparisons[0][1].change, before: matched(comparisons[0][1].before), after: matched(comparisons[0][1].after) }
  const summary = summaries[0] && fullRun(summaries[0][1].runs.map((r) => ({ part: r.answers.supported.yes, total: r.summaries })))
  const judge = judges[0]?.[1]
  const caught = judge && fullRun(judge.runs.map((r) => ({ part: r.caught, total: r.planted })))
  const compared = judge && judge.runs.every((r) => r.compared > 0) ? fullRun(judge.runs.map((r) => ({ part: r.same, total: r.compared }))) : null
  // The miss lists: the last run (yours if you have one, else the course's), and beside it the run before yours, each labeled with the instructions it used.
  const last = scans[scans.length - 1]
  const yours = last?.[0] === 'You'
  const lists = last ? [{ title: `${yours && previous ? 'This run' : last[0]} · ${readVersionName(last[1].version)}`, misses: last[1].misses }] : []
  if (yours && previous) lists.push({ title: `Previous run · ${readVersionName(previous.version)}`, misses: previous.misses })
  const missCount = lists.reduce((n, l) => n + l.misses.length, 0)
  // The two graphs: every saved run of yours as a point (a file from before the line has only its two saved runs), and the misses by field for up to three runs.
  const course = scans.find(([who]) => who === 'The course')?.[1]
  const own = yours ? last[1] : undefined
  const points: RunPoint[] = history ?? [previous, own].filter((s): s is ScanScores => !!s).map((s) => ({ at: s.at, version: s.version, matched: matched(s).part, fields: matched(s).total }))
  const series: MissSeries[] = [
    ...(own ? [{ label: `This run · ${readVersionName(own.version)}`, misses: own.misses, tone: 'this' as const }] : []),
    ...(own && previous ? [{ label: `Previous run · ${readVersionName(previous.version)}`, misses: previous.misses, tone: 'previous' as const }] : []),
    ...(course ? [{ label: `The course · ${readVersionName(course.version)}`, misses: course.misses, tone: 'course' as const }] : []),
  ]
  const severity = pair?.change === 'severity as a fixed choice'
  const gained = pair ? pair.after.part - pair.before.part : 0
  return (
    <>
      <Plain title="Read the scan" empty={!scan} after={scan && (points.length > 0 || series.length > 0) && (
        <details className="scores-graphs">
          <summary>Graphs: run history, and wrong boxes per field</summary>
          {points.length > 0 && <p className="scores-graph-title">Boxes filled in correctly, one point a saved run of yours; the dotted line is the course's original.</p>}
          <RunHistory points={points} course={course && matched(course)} />
          <p className="scores-graph-title">Wrong boxes per field, {series.length > 1 ? 'this run beside the others' : "the course's original"}: which boxes Gemini gets wrong, and whether a new instruction moves them.</p>
          <MissesByField series={series} />
        </details>
      )} explain={scan && (
        <>
          <p><strong>What we did</strong>The app's AI read each of the twelve scanned paper forms, and code compared every box it filled in with the typed record, 46 boxes a form.</p>
          <p><strong>What the number means</strong>{scan.part} boxes came out exactly as the record has them. The other {scan.total - scan.part} are what a nurse would still have to check: {scan.paper} because the paper itself is cut off or left blank, {scan.model} because the AI misread it.</p>
        </>
      )}>
        {/* One labelled column a run, this run first, so the class can compare at a glance. */}
        <Headlines columns unit="boxes filled in correctly" items={[
          ...(yours && last ? [{ label: `This run · ${readVersionName(last[1].version)}`, ...matched(last[1]) }] : []),
          ...(yours && previous ? [{ label: `Previous run · ${readVersionName(previous.version)}`, ...matched(previous) }] : []),
          ...scans.filter(([who]) => who !== 'You').map(([who, s]) => ({ label: `${who} · ${readVersionName(s.version)}`, ...matched(s) })),
        ]} />
      </Plain>
      <Plain title="Two versions, one thing changed" empty={!pair} explain={pair && (
        <>
          <p><strong>What we did</strong>We changed one thing in how the AI reads the form and ran the same twelve scans again. {severity
            ? 'As the app is, the AI copies how bad an allergy is in the words on the paper; in the changed version it must pick one of three words, mild, moderate or severe.'
            : `The changed version: ${pair.change}.`}</p>
          <p><strong>What the numbers mean</strong>{gained > 0 ? `The changed version got ${gained} more boxes right.` : gained < 0 ? `The changed version got ${-gained} fewer boxes right.` : 'Both versions got the same number of boxes right.'}{severity && ' The app keeps the first way, because the fixed list hides it when a word on the paper is cut off, and the nurse should see that.'}</p>
        </>
      )}>
        <Headlines items={comparisons.flatMap(([who, c]) => [
          { label: comparisons.length > 1 ? `${who}: as it is` : 'As it is', ...matched(c.before) },
          { label: comparisons.length > 1 ? `${who}: ${c.change}` : capital(c.change), ...matched(c.after) },
        ])} />
      </Plain>
      <Plain title="Summarize intake" empty={!summary} explain={summary && (
        <>
          <p><strong>What we did</strong>The app wrote a four-line summary of each of the twelve intake forms, as it does for the nurse. A second AI, the judge, read each summary beside its form and answered one yes or no question: does the summary say only what the form says?</p>
          <p><strong>What the number means</strong>{summary.part} of the {summary.total} summaries got a yes. {summary.total - summary.part === 0
            ? 'None of them said anything the form does not say.'
            : `The other ${summary.total - summary.part} said something the form does not say, which is the mistake a nurse would least expect a summary to make.`}</p>
        </>
      )}>
        <Headlines items={summaries.map(([who, s]) => ({ label: who, ...fullRun(s.runs.map((r) => ({ part: r.answers.supported.yes, total: r.summaries }))) }))} />
      </Plain>
      <Plain title="Can you trust the judge?" empty={!caught} explain={caught && (
        <>
          <p><strong>What we did</strong>The judge is an AI too, so we tested it. We took real summaries, put {caught.total} mistakes into them by hand, such as an allergy taken out, a dose of 5 mg turned into 50 and a piece of advice added, and asked the judge to check them.</p>
          <p><strong>What the number means</strong>It caught {caught.part} of the {caught.total}. {compared
            ? `It also gave the same answer as a person on ${compared.part} of ${compared.total} answers.`
            : 'It has not yet been compared with a person\'s answers on real summaries, so take the number as a first sign, not proof.'}</p>
        </>
      )}>
        <Headlines items={judges.map(([who, s]) => ({ label: who, ...fullRun(s.runs.map((r) => ({ part: r.caught, total: r.planted }))) }))} />
      </Plain>
      {/* The misses, one row each, from the last run of Read the scan (yours if you have run it, else the course's).
          Closed until opened, and the open list has a height limit with a handle to drag, so it takes little room. */}
      {missCount > 0 && (
        <div className="scores-part">
          <details className="scores-misses">
            <summary>Which boxes were wrong ({lists.length > 1 ? `${lists[0].misses.length} this run, ${lists[1].misses.length} the run before` : missCount})</summary>
            <p className="muted">Every box from a run of Read the scan that did not match the typed record: the patient, the box, what the record says, what the AI read, and whose miss it is. Each list is labeled with the instructions that run used. {onOpenMiss && 'Click a name to open that box on the form. '}Drag the bottom edge to make the list taller or shorter.</p>
            <div className="scores-misses-list">
              <div className={lists.length > 1 ? 'scores-misses-pair' : undefined}>
                {lists.map((l) => (
                  <div key={l.title}>
                    {lists.length > 1 && <h4>{l.title} ({l.misses.length})</h4>}
                    <Table head={['Patient', 'Box', 'The record says', 'Read as', 'Whose miss']}>
                      {l.misses.map((m) => (
                        <tr key={m.patient + m.field}>
                          <td>{onOpenMiss ? <button type="button" className="link" onClick={() => onOpenMiss(m.patient, m.field)}>{m.patient}</button> : m.patient}</td>
                          <td>{m.field.replaceAll('_', ' ')}</td><td className="wrap">{m.record}</td><td className="wrap">{m.read}</td>
                          <td>{m.whose === 'paper' ? 'The paper' : 'The AI'}</td>
                        </tr>
                      ))}
                    </Table>
                  </div>
                ))}
              </div>
            </div>
          </details>
        </div>
      )}
    </>
  )
}

/** The run shown as the headline: the last one in which no call failed, so its total is the full one. */
function fullRun<R extends { total: number }>(runs: R[]): R {
  const total = Math.max(...runs.map((r) => r.total))
  const full = runs.filter((r) => r.total === total)
  return full[full.length - 1]
}

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1)

/** One part of the simple view: the title, the number, then two boxes: what was done, and what the number means. */
function Plain({ title, explain, empty, children, after }: { title: string; explain: ReactNode; empty: boolean; children: ReactNode; after?: ReactNode }) {
  return (
    <div className="scores-part">
      <h3>{title}</h3>
      {empty ? <p className="notice">No results yet.</p> : children}
      <div className="scores-explain muted">{explain}</div>
      {after}
    </div>
  )
}

/** The headline numbers of one part: one for the course, and one for you once you have run the command. */
function Headlines({ items, unit, columns }: { items: { label: string; part: number; total: number }[]; unit?: string; columns?: boolean }) {
  return (
    <div className={columns ? 'scores-headlines columns' : 'scores-headlines'}>
      {items.map((i) => (
        <div key={i.label} className="scores-headline">
          {(columns || items.length > 1) && <span className="scores-label">{i.label}</span>}
          <strong>{i.part} <span className="of">of {i.total}</span></strong>
          {unit && <span className="unit">{unit}</span>}
        </div>
      ))}
    </div>
  )
}

// ── end Week 8, December 14 ──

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
