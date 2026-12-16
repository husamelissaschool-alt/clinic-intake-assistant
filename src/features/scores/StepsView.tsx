// NEW IN WEEK 8 (December 14). This file did not exist before.
//
// The Scores window as five steps for the class: what we score, the baseline, change the prompt,
// before and after, the judge. December 15 (late night, from a call with Husam: "too complex"): each
// step is now the scoring path at the top with its part lit, two sentences on what we are doing, and
// one main thing. Step 1 is one scanned form beside the boxes the AI got wrong; step 2 one number;
// step 3 the one picker and the one scoring Run button, with exactly what the new prompt changes;
// step 4 a scoreboard; step 5 the judge. The diagram at the bottom stays. Every number comes from the
// saved results (your own file and the course's); the only controls that call the model are the Run
// buttons in steps 3 and 5.
import { useEffect, useState } from 'react'
import { loadPatients } from '../../lib/data'
import { READ_VERSIONS, readVersionName, type ReadVersionKey } from '../../lib/readVersions'
import type { JudgeScores, Patient, ScanMiss, ScanScores, Scores, SummaryScores } from '../../lib/types'
import { READING_FIELDS } from './missTarget'
import type { JudgeRunKind, Progress, RunKind, SavedScores, VersionText } from './scores'

export const STEPS = ['What we score', 'Baseline', 'Change the prompt', 'Before and after', 'Judge'] as const

/** Fields where a wrong reading that looks right is dangerous: allergies, medicines, the blood thinner, the birth date, pregnancy. */
export const DANGEROUS = new Set(['allergies', 'no_known_allergies', 'medications', 'no_medications', 'blood_thinner', 'date_of_birth', 'pregnancy'])
const dangerous = (field: string) => DANGEROUS.has(field)

type Miss = ScanMiss & { patient: string }
type Props = {
  saved: SavedScores
  version: ReadVersionKey
  setVersion: (v: ReadVersionKey) => void
  running: boolean
  /** December 15: which of the panel's runs is going, if any. Any run turns every Run button off. */
  runKind: RunKind | null
  progress: Progress | null
  run: (version: ReadVersionKey) => void
  runJudge: (kind: JudgeRunKind) => void
  noKey?: boolean
  versions: VersionText[] | null
  /** Not used by the steps since December 15 (late night); the panel still passes it. */
  onOpenMiss?: (patient: string, field: string) => void
}

/** The run shown for a set: the last one with the full total. */
const best = (s: ScanScores) => s.runs.reduce((b, r) => (r.fields >= b.fields ? r : b), s.runs[0])
const pct = (part: number, total: number) => (total ? `${((100 * part) / total).toFixed(1)}%` : '')
const key = (m: Miss) => `${m.patient}|${m.field}`
const box = (field: string) => field.replaceAll('_', ' ')
const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1)
const possessive = (name: string) => (name.endsWith('s') ? `${name}'` : `${name}'s`)

/** Two readings of one box with the part where they differ marked, so a one-letter slip is easy to see. */
function differ(a: string, b: string): [React.ReactNode, React.ReactNode] {
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  let end = 0
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++
  const mark = (t: string) => {
    const mid = t.slice(start, t.length - end)
    return <>{t.slice(0, start)}{mid && <mark>{mid}</mark>}{t.slice(t.length - end)}</>
  }
  return [mark(a), mark(b)]
}

/** The last saved run of yours under each version's name. A file from before the list is read from its two saved runs. */
function latestByVersion(own: Scores): Record<string, ScanScores> {
  const fromRuns = Object.fromEntries([own.previousScans, own.scans].filter((s): s is ScanScores => !!s).map((s) => [readVersionName(s.version), s]))
  return { ...fromRuns, ...own.byVersion }
}

export function StepsView({ saved, version, setVersion, running, runKind, progress, run, runJudge, noKey, versions }: Props) {
  const busy = runKind !== null
  const [step, setStep] = useState(0)
  const own = latestByVersion(saved.own)
  const course = saved.course.scans
  const baseline = own.Original ?? course
  const baselineWho = own.Original ? 'Your Original run' : "The course's Original run"
  const chosenName = readVersionName(version)
  const chosen = version === 'original' ? undefined : own[chosenName]
  const [patients, setPatients] = useState<Patient[] | null>(null)
  useEffect(() => {
    loadPatients().then(setPatients).catch(() => setPatients([]))
  }, [])
  const forms = scoredForms(patients, baseline)
  return (
    <div className="steps">
      <nav className="step-tabs" aria-label="Steps">
        {STEPS.map((name, i) => (
          <button key={name} type="button" className={i === step ? 'step-tab current' : 'step-tab'} onClick={() => setStep(i)} aria-current={i === step ? 'step' : undefined}>
            <span className="step-no">{i + 1}</span>{name}
          </button>
        ))}
      </nav>
      <PathStrip step={step} />
      {step === 0 && <WhatWeScore baseline={baseline} patients={patients} />}
      {step === 1 && <Baseline run={baseline} who={baselineWho} forms={forms} />}
      {step === 2 && <ChangePrompt version={version} setVersion={setVersion} versions={versions} running={running} busy={busy} progress={progress} noKey={noKey} onRun={() => run(version)} />}
      {step === 3 && <BeforeAfter baseline={baseline} chosen={chosen} chosenName={chosenName} picked={version} forms={forms} />}
      {step === 4 && <Judge course={saved.course} own={saved.own} runKind={runKind} progress={progress} noKey={noKey} onRun={runJudge} />}
      <p className="step-nav">
        {step > 0 && <button type="button" className="link dark" onClick={() => setStep(step - 1)}>← {STEPS[step - 1]}</button>}
        {step < STEPS.length - 1 && <button type="button" className="link dark" onClick={() => setStep(step + 1)}>{STEPS[step + 1]} →</button>}
      </p>
      <DataFlow step={step} baseline={baseline} chosen={chosen} chosenName={chosenName} summaries={saved.own.summaries ?? saved.course.summaries} judge={saved.own.judge ?? saved.course.judge} />
    </div>
  )
}

/**
 * December 15 (second version): how the data moves through scoring, along the bottom of the steps. A diagram, not
 * buttons: four stages (reading, checking, changing the prompt, judging), each with what goes in, what works on it
 * and what comes out, and the latest saved numbers at every stage, yours where you have a run, the course's
 * otherwise. The stage of the step you are on is lit; in the third stage, the boxes of that step are lit too.
 */
const STAGE_OF_STEP = [0, 1, 2, 2, 3]

function FlowNode({ kind, title, value, note, lit, wide, children }: { kind: 'data' | 'work' | 'result'; title: string; value?: React.ReactNode; note?: React.ReactNode; lit?: boolean; wide?: boolean; children?: React.ReactNode }) {
  return (
    <div className={`flow-node ${kind}${lit ? ' flow-lit' : ''}${wide ? ' wide' : ''}`}>
      <span className="flow-node-title">{title}</span>
      {value !== undefined && <strong className="flow-node-value">{value}</strong>}
      {note && <span className="flow-node-note">{note}</span>}
      {children}
    </div>
  )
}
const Merge = () => <div className="flow-merge" aria-hidden="true" />
const Fork = () => <div className="flow-fork" aria-hidden="true" />
const Down = () => <div className="flow-down" aria-hidden="true" />

function FlowStage({ no, name, steps, line, current, feeds, children }: { no: number; name: string; steps: string; line: string; current: boolean; feeds?: boolean; children: React.ReactNode }) {
  return (
    <section className={`flow-stage${current ? ' current' : ''}${feeds ? ' feeds' : ''}`} aria-label={`Stage ${no}: ${name}`} aria-current={current ? 'step' : undefined}>
      <header className="flow-stage-head">
        <span className="flow-stage-no">{no}</span>
        <span className="flow-stage-name">{name}</span>
        <span className="flow-stage-steps">{current ? `${steps} · you are here` : steps}</span>
      </header>
      <p className="flow-stage-line">{line}</p>
      <div className="flow-body">{children}</div>
    </section>
  )
}

function DataFlow({ step, baseline, chosen, chosenName, summaries, judge }: { step: number; baseline?: ScanScores; chosen?: ScanScores; chosenName: string; summaries?: SummaryScores; judge?: JudgeScores }) {
  const stage = STAGE_OF_STEP[step]
  const b = baseline && best(baseline)
  const c = chosen && best(chosen)
  const before = new Set((baseline?.misses ?? []).map(key))
  const after = new Set((chosen?.misses ?? []).map(key))
  const fixed = [...before].filter((k) => !after.has(k)).length
  const broke = [...after].filter((k) => !before.has(k)).length
  const delta = b && c ? c.matched - b.matched : 0
  const sr = summaries?.runs[summaries.runs.length - 1]
  const jr = judge?.runs[judge.runs.length - 1]
  const yes = (q: 'supported' | 'complete' | 'no_advice') => (sr ? `${sr.answers[q].yes} of ${sr.summaries}` : '—')
  return (
    <figure className="flow" aria-label="How the data moves through scoring">
      <figcaption className="flow-title">
        <span className="scores-label">How the data moves through scoring</span>
        <span className="flow-key" aria-hidden="true">
          <span><i className="flow-swatch data" />what goes in</span>
          <span><i className="flow-swatch work" />what works on it</span>
          <span><i className="flow-swatch result" />what comes out</span>
        </span>
        <span className="muted">Latest saved numbers: yours where you have a run, the course's otherwise.</span>
      </figcaption>
      <div className="flow-stages">
        <FlowStage no={1} name="Reading" steps="Step 1" line="The forms and the prompt go into Gemini; the filled boxes come out." current={stage === 0} feeds>
          <div className="flow-pair">
            <FlowNode kind="data" title="Paper forms" value={b ? b.forms : '—'} note="scanned intake forms, one for each patient" />
            <FlowNode kind="data" title="Prompt" value="Original" note="the instructions that tell Gemini how to read a form" />
          </div>
          <Merge />
          <FlowNode kind="work" title="Gemini" note={baseline?.model ? `the AI model (${baseline.model}) reads each scan` : 'the AI model reads each scan'} />
          <Down />
          <FlowNode kind="result" title="Filled boxes" value={b ? b.fields : '—'} note={b && b.forms ? `what Gemini read, ${Math.round(b.fields / b.forms)} boxes on each form` : 'what Gemini read'} />
        </FlowStage>
        <FlowStage no={2} name="Checking" steps="Step 2" line="Code compares each box with the answer key." current={stage === 1} feeds>
          <div className="flow-pair">
            <FlowNode kind="data" title="Filled boxes" value={b ? b.fields : '—'} note="what Gemini read, from stage 1" />
            <FlowNode kind="data" title="Answer key" value={b ? b.forms : '—'} note="typed records: the intake forms already in the app" />
          </div>
          <Merge />
          <FlowNode kind="work" title="Code" note="the app's own code, no AI: is each box the same as the answer key?" />
          <Fork />
          <div className="flow-pair">
            <FlowNode kind="result" title="Score" value={b ? `${b.matched} of ${b.fields}` : '—'} note={b ? `boxes that match the answer key · ${pct(b.matched, b.fields)}` : 'no run yet'} />
            <FlowNode kind="result" title="Wrong boxes" value={b ? b.fields - b.matched : '—'} note={b ? `${b.paper} the paper's fault, ${b.model} the AI's mistakes` : undefined} />
          </div>
        </FlowStage>
        <FlowStage no={3} name="Changing the prompt" steps="Steps 3 and 4" line="A new prompt reads the same forms; the two runs are compared." current={stage === 2}>
          <div className="flow-pair">
            <FlowNode kind="data" title="New prompt" value={chosenName} note="the version picked in step 3" lit={step === 2} />
            <FlowNode kind="data" title="Same forms" value={b ? b.forms : '—'} note="the same scans as stage 1" lit={step === 2} />
          </div>
          <Merge />
          <FlowNode kind="work" title="Gemini" note="reads every form again, now with the new prompt" lit={step === 2} />
          <Down />
          <div className="flow-pair">
            <FlowNode kind="result" title="Before" value={b ? b.matched : '—'} note="boxes right with the Original prompt" lit={step === 3} />
            <FlowNode kind="result" title="After" value={c ? c.matched : '—'} note={c ? `boxes right with ${chosenName}` : 'not run yet'} lit={step === 2 || step === 3} />
          </div>
          <Merge />
          <FlowNode kind="result" title="Fixed and broke" lit={step === 3}
            value={chosen ? <><span className="fixed">{fixed} fixed</span> · <span className="broke">{broke} broke</span></> : '—'}
            note={chosen ? `fixed: wrong before, right after; broke: right before, wrong after · ${delta === 0 ? 'the score did not move' : `${delta > 0 ? '+' : '−'}${Math.abs(delta)} boxes right`}` : 'run a version in step 3'} />
        </FlowStage>
        <FlowStage no={4} name="Judging" steps="Step 5" line="A second AI grades the summaries; planted mistakes check the judge." current={stage === 3}>
          <div className="flow-pair">
            <FlowNode kind="data" title="Summaries" value={sr ? sr.summaries : '—'} note="four-line summaries the app wrote, one for each form" />
            <FlowNode kind="data" title="Rubric" value="3" note="yes-or-no questions the judge answers about each summary" />
          </div>
          <Merge />
          <FlowNode kind="work" title="Second AI, the judge" note={summaries?.judge ?? judge?.judge ? `another AI model (${summaries?.judge ?? judge?.judge}) grades each summary against its form` : 'another AI model grades each summary against its form'} />
          <Down />
          <FlowNode kind="result" title="Summaries the judge said yes to" wide>
            <ul className="flow-yes">
              <li><b>{yes('supported')}</b> say only what the form says</li>
              <li><b>{yes('complete')}</b> leave out nothing important</li>
              <li><b>{yes('no_advice')}</b> give no advice or diagnosis</li>
            </ul>
          </FlowNode>
          <Down />
          <FlowNode kind="data" title="Planted mistakes" value={jr ? jr.planted : '—'} note="summaries with one mistake written in on purpose, to test the judge" />
          <Down />
          <FlowNode kind="result" title="The judge, checked" value={jr ? `${jr.caught} of ${jr.planted} caught` : '—'} note="planted mistakes the judge spotted; a judge worth trusting finds them all" />
        </FlowStage>
      </div>
    </figure>
  )
}

/** The scored forms' patients, in record order: the patients whose form is one of the course's scans. Falls back on the names in the misses. */
function scoredForms(patients: Patient[] | null, run?: ScanScores): string[] {
  const scanned = (patients ?? []).filter((p) => p.intake.scan_file?.startsWith('fixtures/')).sort((x, y) => x.record_no.localeCompare(y.record_no))
  if (scanned.length) return scanned.map((p) => p.fullName)
  return [...new Set((run?.misses ?? []).map((m) => m.patient))]
}

/**
 * Every box of every scored form, one row a form and one square a box (December 15, late night: step 2 needed a picture
 * of its number). Pointing at a square says which patient and box it is. In step 4 the same grid lights what the new
 * prompt fixed and broke.
 */
/** The boxes the scoring checks: every reading box but no_insurance, which the answer key leaves out (server/scoreReading.ts). */
const SCORED_FIELDS = READING_FIELDS.filter((f) => f !== 'no_insurance')
type Cell = 'right' | 'ai' | 'paper' | 'fixed' | 'broke' | 'still'
const CELL_TEXT: Record<Cell, string> = { right: 'right', ai: "wrong, the AI's mistake", paper: "wrong, the paper's fault", fixed: 'fixed by the new prompt', broke: 'broken by the new prompt', still: 'wrong before and after' }

function BoxGrid({ forms, cell, legend, label }: { forms: string[]; cell: (patient: string, field: string) => { kind: Cell; miss?: Miss }; legend: Cell[]; label: string }) {
  if (forms.length === 0) return null
  return (
    <figure className="box-grid" aria-label={label}>
      <div className="box-grid-rows">
        {forms.map((patient) => (
          <div key={patient} className="box-grid-row">
            <span className="box-grid-name" title={patient}>{patient.split(' ')[0]}</span>
            {SCORED_FIELDS.map((field) => {
              const { kind, miss } = cell(patient, field)
              const what = miss ? `: the AI read ${miss.read ? `"${miss.read}"` : 'nothing'}, the answer key says ${miss.record ? `"${miss.record}"` : 'nothing'}` : ''
              return <i key={field} className={`box ${kind}`} title={`${patient} · ${box(field)} · ${CELL_TEXT[kind]}${what}`} />
            })}
          </div>
        ))}
      </div>
      <figcaption className="box-grid-key">
        <span>{forms.length} forms × {SCORED_FIELDS.length} boxes. Point at a square to see it.</span>
        {legend.map((k) => <span key={k}><i className={`box ${k}`} />{capital(CELL_TEXT[k])}</span>)}
      </figcaption>
    </figure>
  )
}

/** The plain words at the top of every step: what we are doing, in two sentences. */
function Explain({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="step-explain">
      <strong>{title}</strong>
      <p>{children}</p>
    </div>
  )
}

/**
 * The scoring path along the top of every step (December 15, late night, from a call with Husam: lean on visuals).
 * The same boxes and colours as the diagram at the bottom, without numbers: the reading test on one row, the judge on
 * the other, and the part the step is about lit.
 */
const LIT: Record<number, string[]> = {
  0: ['form', 'read'],
  1: ['check', 'board'],
  2: ['prompt', 'read'],
  3: ['board'],
  4: ['summary', 'judge', 'grades'],
}

function PathNode({ id, step, kind, title, note }: { id: string; step: number; kind: 'data' | 'work' | 'result'; title: string; note: string }) {
  const lit = LIT[step]?.includes(id)
  return (
    <div className={`flow-node ${kind}${lit ? ' flow-lit' : ''}`}>
      <span className="flow-node-title">{title}</span>
      <span className="flow-node-note">{note}</span>
    </div>
  )
}
const Arrow = () => <span className="path-arrow" aria-hidden="true" />

function PathStrip({ step }: { step: number }) {
  const judging = step === 4
  return (
    <figure className="path-strip" aria-label="The scoring path; the part this step is about is lit">
      <div className={judging ? 'path-row dim' : 'path-row'}>
        <span className="path-row-label">Reading test</span>
        <div className="path-pair">
          <PathNode id="form" step={step} kind="data" title="Scanned form" note="the patient's paper form" />
          <PathNode id="prompt" step={step} kind="data" title="Prompt" note="the instructions we can change" />
        </div>
        <Arrow />
        <PathNode id="read" step={step} kind="work" title="Gemini reads it" note="fills in 46 boxes" />
        <Arrow />
        <PathNode id="check" step={step} kind="work" title="Code checks each box" note="against the answer key, no AI" />
        <Arrow />
        <PathNode id="board" step={step} kind="result" title="Scoreboard" note="boxes right, fixed, broke" />
      </div>
      <div className={judging ? 'path-row' : 'path-row dim'}>
        <span className="path-row-label">Judge</span>
        <PathNode id="summary" step={step} kind="data" title="Summary" note="the app's short summary of a form" />
        <Arrow />
        <PathNode id="judge" step={step} kind="work" title="Judge, a second AI" note="reads it beside the form" />
        <Arrow />
        <PathNode id="grades" step={step} kind="result" title="Grades" note="three yes-or-no answers" />
      </div>
    </figure>
  )
}

/** What each step 5 button does, in one sentence above it (December 15, from a call with Husam: "And it's judging what?"). */
const JUDGE_RUNS: { kind: JudgeRunKind; label: string; what: string; cost: string; step: (done: number, total: number) => string }[] = [
  { kind: 'summaries', label: 'Write and judge the 12 summaries', what: 'Gemini writes a short summary of each form, then the judge grades each one against its form with three yes-or-no questions.', cost: '24 calls with your key (12 to write, 12 to judge), about three minutes', step: (d, t) => `Summary ${d} of ${t} written and judged` },
  { kind: 'judge', label: 'Check the judge on the planted mistakes', what: 'The judge grades 18 saved summaries, 6 of them with a mistake written in on purpose, to see if it catches them.', cost: '18 calls with your key, about four minutes', step: (d, t) => `Summary ${d} of ${t} judged` },
]

function JudgeRuns({ runKind, progress, noKey, onRun }: { runKind: RunKind | null; progress: Progress | null; noKey?: boolean; onRun: (kind: JudgeRunKind) => void }) {
  return (
    <div className="judge-runs">
      <h4>Run it yourself</h4>
      {JUDGE_RUNS.map((r) => {
        const going = runKind === r.kind
        const done = going && progress?.running && progress.kind === r.kind ? progress.done : 0
        const total = going && progress?.total ? progress.total : r.kind === 'summaries' ? 12 : 18
        return (
          <div key={r.kind} className="judge-run">
            <h5>{r.label}</h5>
            <p className="judge-what">{r.what}</p>
            <div className="judge-run-foot">
              <span className="muted">{r.cost}.</span>
              <button type="button" className="primary small" disabled={runKind !== null || noKey} title={noKey ? 'Add a Gemini key in Settings first' : undefined} onClick={() => onRun(r.kind)} aria-label={`Run: ${r.label}`}>
                {going ? 'Running…' : 'Run'}
              </button>
            </div>
            {going && (
              <div className="run-progress">
                <progress value={done} max={total} />
                <span>{done === 0 ? 'Starting…' : r.step(done, total)}</span>
              </div>
            )}
          </div>
        )
      })}
      {noKey && <p className="muted">These buttons need a Gemini key. Add one in Settings first.</p>}
    </div>
  )
}

function Metric({ value, label }: { value: string | number; label: string }) {
  return (
    <div className="metric">
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  )
}

// ── Step 1 ───────────────────────────────────────────────────────────────────────────────────────
/** The form of the baseline with the most AI mistakes: the hook, shown big beside the boxes the AI got wrong. */
function WhatWeScore({ baseline, patients }: { baseline?: ScanScores; patients: Patient[] | null }) {
  const [shown, setShown] = useState(0)
  const misses = baseline?.misses ?? []
  const aiCount = (name: string) => misses.filter((m) => m.patient === name && m.whose === 'model').length
  const names = [...new Set(misses.map((m) => m.patient))].filter((n) => aiCount(n) > 0).sort((x, y) => aiCount(y) - aiCount(x))
  const name = names[shown % Math.max(names.length, 1)]
  const patient = patients?.find((p) => p.fullName === name)
  const scan = patient?.intake.scan_file ? patient.intake : null
  const wrong = misses.filter((m) => m.patient === name && m.whose === 'model')
  const paper = misses.filter((m) => m.patient === name && m.whose === 'paper').length
  const r = baseline && best(baseline)
  const perForm = r && r.forms ? Math.round(r.fields / r.forms) : 46
  const rest = perForm - wrong.length - paper
  return (
    <section className="step">
      <Explain title="What we score">
        The AI reads a scanned paper form into boxes. Code checks every box against the typed record, the answer key; red is a
        box the AI got wrong.
      </Explain>
      {!name ? <p className="notice">No saved results yet.</p> : (
        <div className="hook">
          <div className="hook-scan">
            <div className="hook-head">
              <span className="scores-label">{possessive(name)} paper form</span>
              {names.length > 1 && (
                <button type="button" className="link dark" onClick={() => setShown((i) => i + 1)}>
                  Another form ({(shown % names.length) + 1} of {names.length}) →
                </button>
              )}
            </div>
            {scan ? (
              /\.pdf$/i.test(scan.scan_file ?? '')
                ? <iframe src={`/api/scans/${scan.id}`} title={`${possessive(name)} scanned form`} />
                : <img src={`/api/scans/${scan.id}`} alt={`${possessive(name)} scanned intake form`} />
            ) : <p className="muted">{patients ? 'This form has no scan on this computer.' : 'Loading the scan…'}</p>}
          </div>
          <div className="hook-read">
            <span className="scores-label">What the AI read, where it was wrong</span>
            <ul className="hook-list">
              {wrong.map((m) => {
                const [ai, answer] = m.read && m.record ? differ(m.read, m.record) : [m.read || '(left empty)', m.record || '(empty)']
                return (
                  <li key={key(m)}>
                    <span className={dangerous(m.field) ? 'hook-box danger-box' : 'hook-box'}>{capital(box(m.field))}</span>
                    <span className="hook-ai">AI read: {ai}</span>
                    <span className="hook-key">Answer key: {answer}</span>
                  </li>
                )
              })}
            </ul>
            <p className="muted hook-rest">
              The other {rest} boxes matched the typed record.
              {paper > 0 && ` ${paper === 1 ? 'One more box was' : `${paper} more boxes were`} blank or cut off on the paper, so no reader could get ${paper === 1 ? 'it' : 'them'}.`}
            </p>
          </div>
        </div>
      )}
    </section>
  )
}

// ── Step 2 ───────────────────────────────────────────────────────────────────────────────────────
function Baseline({ run, who, forms }: { run?: ScanScores; who: string; forms: string[] }) {
  const r = run && best(run)
  const byKey = new Map((run?.misses ?? []).map((m) => [key(m), m]))
  return (
    <section className="step">
      <Explain title="Baseline">
        This is the score with the Original prompt, the instructions the app uses today. Every change we try is measured against
        this number.
      </Explain>
      {r ? (
        <>
          <div className="big-score">
            <span className="scores-label">{who}</span>
            <strong>{r.matched} <span className="of">of {r.fields}</span></strong>
            <span className="unit">boxes right on the 12 forms · {pct(r.matched, r.fields)}</span>
          </div>
          <p className="step-line">
            <strong>{r.model}</strong> of the {r.fields - r.matched} wrong boxes are the AI's mistakes; a better prompt can try to fix
            those. The other {r.paper} are the paper's: blank, cut off, or written beside the box.
          </p>
          <BoxGrid forms={forms} label="Every box of every form, with the Original prompt" legend={['right', 'ai', 'paper']}
            cell={(patient, field) => {
              const m = byKey.get(`${patient}|${field}`)
              return { kind: !m ? 'right' : m.whose === 'paper' ? 'paper' : 'ai', miss: m }
            }} />
        </>
      ) : <p className="notice">No Original run saved yet.</p>}
    </section>
  )
}

// ── Step 3 ───────────────────────────────────────────────────────────────────────────────────────
function ChangePrompt({ version, setVersion, versions, running, busy, progress, noKey, onRun }: { version: ReadVersionKey; setVersion: (v: ReadVersionKey) => void; versions: VersionText[] | null; running: boolean; busy: boolean; progress: Progress | null; noKey?: boolean; onRun: () => void }) {
  const picked = versions?.find((v) => v.key === version)
  const originalLines = (versions?.find((v) => v.key === 'original')?.prompt ?? '').split(/\r?\n/)
  const pickedLines = picked?.prompt.split(/\r?\n/) ?? []
  const inOriginal = new Set(originalLines.map((l) => l.trim()))
  const inPicked = new Set(pickedLines.map((l) => l.trim()))
  const added = pickedLines.filter((l) => l.trim() && !inOriginal.has(l.trim()))
  const removed = originalLines.filter((l) => l.trim() && !inPicked.has(l.trim()))
  const done = progress?.done ?? 0
  const total = progress?.total || 12
  return (
    <section className="step">
      <Explain title="Change the prompt">
        We change only the instructions: same model, same forms, same checks. Pick a version, see exactly what it adds, and press
        Run.
      </Explain>
      <div className="scores-run-row">
        <label className="scores-version">
          Prompt version
          <select value={version} disabled={busy} onChange={(e) => setVersion(e.target.value as ReadVersionKey)}>
            {READ_VERSIONS.map((v) => <option key={v.key} value={v.key}>{v.name}</option>)}
          </select>
        </label>
        <button type="button" className="primary small" disabled={busy || noKey} title={noKey ? 'Add a Gemini key in Settings first' : undefined} onClick={onRun}>
          {running ? 'Scoring…' : 'Run'}
        </button>
        <span className="muted run-cost">12 calls with your key, about two minutes.</span>
      </div>
      {noKey && <p className="muted">Run needs a Gemini key. Add one in Settings first.</p>}
      {running && (
        <div className="run-progress">
          <progress value={done} max={total} />
          <span>{done === 0 ? 'Starting…' : `Form ${done} of ${total} read`}{progress?.version && progress.version !== version ? ` (${readVersionName(progress.version)})` : ''}</span>
        </div>
      )}
      {!versions ? <p className="muted">Loading the instructions…</p> : (
        <>
          <div className="prompt-diff">
            <span className="scores-label">What changed from the Original</span>
            {version === 'original' ? (
              <p className="muted">Nothing: this is the Original, the baseline. Pick another version to see what it changes.</p>
            ) : (
              <>
                {picked && <p className="prompt-diff-about">{picked.name}: {picked.about}</p>}
                {added.map((l, i) => <p key={`a${i}`} className="diff-line added"><b>+ added</b>{l.trim()}</p>)}
                {removed.map((l, i) => <p key={`r${i}`} className="diff-line removed"><b>− removed</b><s>{l.trim()}</s></p>)}
                {added.length === 0 && removed.length === 0 && <p className="muted">No line differs from the Original.</p>}
              </>
            )}
          </div>
          <div>
            <span className="scores-label">{version === 'original' ? 'The Original prompt' : 'The new prompt'}, as Gemini receives it</span>
            <pre className="prompt-text" aria-label="The reading instructions, changed lines in green">
              {pickedLines.map((l, i) => (l.trim() && !inOriginal.has(l.trim()) ? <mark key={i} className="added">{l}{'\n'}</mark> : `${l}\n`))}
            </pre>
          </div>
        </>
      )}
    </section>
  )
}

// ── Step 4 ───────────────────────────────────────────────────────────────────────────────────────
function BeforeAfter({ baseline, chosen, chosenName, picked, forms }: { baseline?: ScanScores; chosen?: ScanScores; chosenName: string; picked: ReadVersionKey; forms: string[] }) {
  const b = baseline && best(baseline)
  const c = chosen && best(chosen)
  const delta = b && c ? c.matched - b.matched : 0
  const before = new Map((baseline?.misses ?? []).map((m) => [key(m), m]))
  const after = new Map((chosen?.misses ?? []).map((m) => [key(m), m]))
  const fixed = (baseline?.misses ?? []).filter((m) => !after.has(key(m)))
  const broke = (chosen?.misses ?? []).filter((m) => !before.has(key(m)))
  const name = (m: Miss) => `${possessive(m.patient)} ${box(m.field)}`
  const some = (ms: Miss[]) => `${ms.slice(0, 3).map(name).join(', ')}${ms.length > 3 ? `, and ${ms.length - 3} more` : ''}.`
  return (
    <section className="step">
      <Explain title="Before and after">
        The same forms scored with the new prompt, beside the Original. Fixed means wrong before and right now; broke means right
        before and wrong now.
      </Explain>
      {!b ? <p className="notice">No Original run saved yet.</p> : picked === 'original' ? (
        <p className="notice">Pick a new prompt version in step 3 to compare it with the Original.</p>
      ) : !c ? (
        <p className="notice">{chosenName} has not been run yet. Go to step 3 and press Run.</p>
      ) : (
        <>
          <div className="scoreboard">
            <div className="board-box">
              <span className="scores-label">Boxes right: Original → {chosenName}</span>
              <strong>{b.matched} → {c.matched}</strong>
              <span className={delta > 0 ? 'delta up' : delta < 0 ? 'delta down' : 'delta flat'}>{delta > 0 ? `+${delta}` : delta < 0 ? `−${-delta}` : 'no change'}{delta !== 0 && ' boxes'}</span>
            </div>
            <div className="board-box fixed">
              <span className="scores-label">Fixed</span>
              <strong>{fixed.length}</strong>
              <span className="unit">wrong before, right now</span>
            </div>
            <div className="board-box broke">
              <span className="scores-label">Broke</span>
              <strong>{broke.length}</strong>
              <span className="unit">right before, wrong now</span>
            </div>
          </div>
          <BoxGrid forms={forms} label={`Every box, the Original against ${chosenName}`} legend={['fixed', 'broke', 'still', 'right']}
            cell={(patient, field) => {
              const k = `${patient}|${field}`
              const b4 = before.get(k)
              const now = after.get(k)
              return { kind: b4 && now ? 'still' : b4 ? 'fixed' : now ? 'broke' : 'right', miss: now ?? b4 }
            }} />
          {fixed.length > 0 && <p className="step-line"><strong className="fixed">Fixed:</strong> {some(fixed)}</p>}
          {broke.length > 0 && <p className="step-line"><strong className="broke">Broke:</strong> {some(broke)}</p>}
        </>
      )}
    </section>
  )
}

// ── Step 5 ───────────────────────────────────────────────────────────────────────────────────────
/** One set of numbers: yours once you have run it, the course's until then. */
function Judge({ course, own, runKind, progress, noKey, onRun }: { course: Scores; own: Scores; runKind: RunKind | null; progress: Progress | null; noKey?: boolean; onRun: (kind: JudgeRunKind) => void }) {
  const mine = !!(own.summaries || own.judge)
  const summaries: SummaryScores | undefined = mine ? own.summaries ?? course.summaries : course.summaries
  const judge: JudgeScores | undefined = mine ? own.judge ?? course.judge : course.judge
  const sr = summaries?.runs[summaries.runs.length - 1]
  const jr = judge?.runs[judge.runs.length - 1]
  return (
    <section className="step">
      <Explain title="Judge">
        A second AI grades the summaries the app writes. Then we test the judge itself with mistakes we planted on purpose.
      </Explain>
      {!sr && !jr ? <p className="notice">No summary or judge results saved yet.</p> : (
        <div>
          <span className="scores-label">{mine ? 'Your latest run' : "The course's saved run"}</span>
          <div className="metric-cards">
            {sr && <Metric value={`${sr.answers.supported.yes} of ${sr.summaries}`} label="say only what the form says" />}
            {sr && <Metric value={`${sr.answers.complete.yes} of ${sr.summaries}`} label="leave out nothing important" />}
            {sr && <Metric value={`${sr.answers.no_advice.yes} of ${sr.summaries}`} label="give no advice or diagnosis" />}
            {jr && <Metric value={`${jr.caught} of ${jr.planted}`} label="planted mistakes the judge caught" />}
          </div>
        </div>
      )}
      <JudgeRuns runKind={runKind} progress={progress} noKey={noKey} onRun={onRun} />
    </section>
  )
}
