// NEW IN WEEK 8 (December 14). This file did not exist before.
//
// The Scores window as five steps for the class: what we score, the baseline, change the prompt,
// before and after, the judge. December 15 (late night, from a call with Husam: "too complex"): each
// step is now the scoring path at the top with its part lit, two sentences on what we are doing, and
// one main thing. Step 1 is one scanned form beside the boxes the AI got wrong; step 2 one number;
// step 3 the one picker and the one scoring Run button, with exactly what the new prompt changes;
// step 4 a scoreboard; step 5 the judge. The diagram at the bottom stays. December 16: a band names the step
// you are on, and every part of the window is a card with its own title (Part). Every number comes from the
// saved results (your own file and the course's); the only controls that call the model are the Run
// buttons in steps 3 and 5.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { loadPatients } from '../../lib/data'
import { READ_VERSIONS, readVersionName, type ReadVersionKey } from '../../lib/readVersions'
import type { JudgeScores, Patient, ScanMiss, ScanScores, Scores, SummaryScores } from '../../lib/types'
import { READING_FIELDS } from './missTarget'
// The answer key comes from the scoring code itself, so the page cannot show a different key from the one the score used.
import { answerKey, show, type ScoredReading } from '../../../server/scoreReading.ts'
import type { JudgeRunKind, Progress, RunKind, SavedScores, VersionText } from './scores'

export const STEPS = ['What we score', 'Baseline', 'Change the prompt', 'Before and after', 'Judge'] as const
/** What we are doing in each step, in two sentences, for the band at the top. */
const STEP_LINES = [
  'The AI reads a scanned paper form into boxes. Code checks every box against the typed record, the answer key; red is a box the AI got wrong.',
  'This is the score with the Original prompt, the instructions the app uses today. Every change we try is measured against this number.',
  'We change only the instructions: same model, same forms, same checks. Pick a version, see exactly what it adds, and press Run.',
  'The same forms scored with the new prompt, beside the Original. Fixed means wrong before and right now; broke means right before and wrong now.',
  'A second AI grades the summaries the app writes. Then we test the judge itself with mistakes we planted on purpose.',
]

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
  const top = useRef<HTMLDivElement>(null)
  /** A new step starts at its top, wherever you had scrolled to in the last one. */
  function goTo(next: number) {
    setStep(next)
    top.current?.closest('.settings')?.scrollTo({ top: 0 })
  }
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
    <div className="steps" ref={top}>
      <nav className="step-tabs" aria-label="Steps">
        {STEPS.map((name, i) => (
          <button key={name} type="button" className={i === step ? 'step-tab current' : 'step-tab'} onClick={() => goTo(i)} aria-current={i === step ? 'step' : undefined}>
            <span className="step-no">{i + 1}</span>{name}
          </button>
        ))}
      </nav>
      <header className="step-band">
        <span className="step-band-no">Step {step + 1} of {STEPS.length}</span>
        <h3>{STEPS[step]}</h3>
        <p>{STEP_LINES[step]}</p>
      </header>
      <PathStrip step={step} />
      {step === 0 && <WhatWeScore baseline={baseline} patients={patients} />}
      {step === 1 && <Baseline run={baseline} who={baselineWho} forms={forms} patients={patients} />}
      {step === 2 && <ChangePrompt version={version} setVersion={setVersion} versions={versions} running={running} busy={busy} progress={progress} noKey={noKey} onRun={() => run(version)} />}
      {step === 3 && <BeforeAfter baseline={baseline} chosen={chosen} chosenName={chosenName} picked={version} forms={forms} patients={patients} />}
      {step === 4 && <Judge course={saved.course} own={saved.own} runKind={runKind} progress={progress} noKey={noKey} onRun={runJudge} />}
      <p className="step-nav">
        {step > 0 && <button type="button" className="secondary" onClick={() => goTo(step - 1)}>← Step {step}: {STEPS[step - 1]}</button>}
        {step < STEPS.length - 1 && <button type="button" className="primary" onClick={() => goTo(step + 1)}>Step {step + 2}: {STEPS[step + 1]} →</button>}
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
    <Part title="How the data moves through scoring" tag="All the steps together">
    <figure className="flow" aria-label="How the data moves through scoring">
      <figcaption className="flow-title">
        <span className="flow-key" aria-hidden="true">
          <span><i className="flow-swatch data" />what goes in</span>
          <span><i className="flow-swatch work" />what works on it</span>
          <span><i className="flow-swatch result" />what comes out</span>
        </span>
        <span className="muted">The same work for all {b ? b.forms : 'the'} forms, with the latest saved numbers: yours where you have a run, the course's otherwise.</span>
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
    </Part>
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
const CELL_TEXT: Record<Cell, string> = { right: 'correct', ai: "wrong, the AI's mistake", paper: "wrong, the paper's fault", fixed: 'fixed by the new prompt', broke: 'broken by the new prompt', still: 'wrong before and after' }

/**
 * What each color means, a sentence a color, for the list under the grid. Whose mistake it is comes from scoreReading in
 * server/scoreReading.ts: the paper's only when the paper does not show the full answer (server/paperKey.ts) and the AI
 * copied what the paper does show. Every other wrong box is the AI's.
 */
type Legend = [Cell, string][]
const BASELINE_LEGEND: Legend = [
  ['right', 'The AI read the same thing the answer key says.'],
  ['ai', 'The AI misread the box or left it empty, and the paper does not explain why. A better prompt may fix it.'],
  ['paper', 'The full answer is not in the box on the paper: it is cut off, or written somewhere else. The AI copied what the box shows, so we do not blame the AI.'],
]
const COMPARE_LEGEND: Legend = [
  ['fixed', 'Wrong with the Original prompt, right with the new one.'],
  ['broke', 'Right with the Original prompt, wrong with the new one.'],
  ['still', "Both prompts got it wrong. Point at the square to see if it is the AI's mistake or the paper's."],
  ['right', 'Both prompts read the same thing the answer key says.'],
]

type Tip = { patient: string; field: string; kind: Cell; miss?: Miss; at: DOMRect }
/** Wider for a long answer, such as a list of medicines, so the pop-up stays short enough for a laptop screen. */
const tipWidth = (words: string) => (words.length > 110 ? 560 : 440)

/** Where the pop-up goes: on the side of the square with more room, and never past the edge of the screen. */
function tipPlace(at: DOMRect, wanted: number): React.CSSProperties {
  const screen = document.documentElement.clientWidth
  const width = Math.min(wanted, screen - 24)
  const across = { width, left: Math.max(12, Math.min(at.left - 24, screen - width - 12)) }
  return at.top > window.innerHeight / 2 ? { ...across, bottom: window.innerHeight - at.top + 10 } : { ...across, top: at.bottom + 10 }
}

/** A saved value in words: an empty box and a tick box say so. */
const inWords = (value: string) => (value === 'empty' || value === '' ? '(left empty)' : value === 'true' ? 'Ticked' : value === 'false' ? 'Not ticked' : value)

/**
 * The pop-up for one square: the patient, then one labeled row a fact. A right box has no saved reading (only the wrong
 * ones are saved), so its row says it matched. In step 4 the small words say which prompt the reading came from.
 */
function BoxTip({ tip, answer }: { tip: Tip; answer?: string }) {
  const { kind, miss } = tip
  // The result is the title of the square's own bubble in the list under the grid, so the two always use the same words.
  const tone = kind === 'right' ? 'good' : kind === 'fixed' ? 'fixed' : kind === 'ai' || kind === 'broke' ? 'bad' : 'gray'
  const from = kind === 'fixed' ? 'before, with the Original prompt' : kind === 'broke' || kind === 'still' ? 'with the new prompt' : ''
  const whose = kind === 'broke' || kind === 'still' ? (miss?.whose === 'paper' ? "the paper's fault" : "the AI's mistake") : ''
  return (
    <div className="box-tip" style={tipPlace(tip.at, tipWidth(miss ? miss.read + miss.record : answer ?? ''))}>
      <h5>{tip.patient}</h5>
      <dl>
        <dt>Box</dt>
        <dd>{capital(box(tip.field))}</dd>
        <dt>What the AI read</dt>
        <dd>{miss ? inWords(miss.read) : 'Same as the answer key'}{from && <small>{from}</small>}</dd>
        <dt>Answer key</dt>
        <dd>{miss ? inWords(miss.record) : answer === undefined ? 'Not on this computer' : inWords(answer)}</dd>
        <dt>Result</dt>
        <dd><span className={`tip-result ${tone}`}>{capital(CELL_TEXT[kind])}</span>{whose && <small>{whose}</small>}</dd>
      </dl>
    </div>
  )
}

function BoxGrid({ forms, patients, cell, legend, label }: { forms: string[]; patients: Patient[] | null; cell: (patient: string, field: string) => { kind: Cell; miss?: Miss }; legend: Legend; label: string }) {
  // The pop-up is our own, not the browser's title tooltip, because that one takes the computer's colors (black) and CSS cannot change it.
  const [tip, setTip] = useState<Tip | null>(null)
  useEffect(() => {
    if (!tip) return
    const hide = () => setTip(null)
    window.addEventListener('scroll', hide, true) // true: the Scores window scrolls, not the page
    return () => window.removeEventListener('scroll', hide, true)
  }, [tip])
  if (forms.length === 0) return null
  const record = tip && patients?.find((p) => p.fullName === tip.patient)
  const answer = tip && record ? show(answerKey(record, record.intake)[tip.field as keyof ScoredReading]) : undefined
  return (
    <figure className="box-grid" aria-label={label}>
      <div className="box-grid-rows" onMouseLeave={() => setTip(null)}>
        {forms.map((patient) => (
          <div key={patient} className="box-grid-row">
            <span className="box-grid-name" title={patient} onMouseEnter={() => setTip(null)}>{patient.split(' ')[0]}</span>
            {SCORED_FIELDS.map((field) => {
              const { kind, miss } = cell(patient, field)
              const what = miss ? `: the AI read ${miss.read ? `"${miss.read}"` : 'nothing'}, the answer key says ${miss.record ? `"${miss.record}"` : 'nothing'}` : ''
              const text = `${patient} · ${box(field)} · ${CELL_TEXT[kind]}${what}`
              return <i key={field} className={`box ${kind}`} role="img" aria-label={text} onMouseEnter={(e) => setTip({ patient, field, kind, miss, at: e.currentTarget.getBoundingClientRect() })} />
            })}
          </div>
        ))}
      </div>
      <figcaption className="box-grid-key">
        <p>{forms.length} forms × {SCORED_FIELDS.length} boxes. Point at a square to see it.</p>
        <ul>
          {legend.map(([k, why]) => <li key={k}><i className={`box ${k}`} /><b>{capital(CELL_TEXT[k])}</b><span>{why}</span></li>)}
        </ul>
      </figcaption>
      {tip && createPortal(<BoxTip tip={tip} answer={answer} />, document.body)}
    </figure>
  )
}

/** One part of the window: a card with its own title bar, so it is clear where one part ends and the next begins. */
function Part({ title, tag, children }: { title: string; tag?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="part" aria-label={title}>
      <header className="part-head">
        <h4>{title}</h4>
        {tag && <span className="part-tag">{tag}</span>}
      </header>
      <div className="part-body">{children}</div>
    </section>
  )
}

/**
 * The path at the top of every step: what happens to ONE form, with no totals. The diagram at the bottom is the same
 * work for all the forms, with the saved numbers. Redrawn December 16, because the first version hid the answer key in
 * a note, joined the form and the prompt to one loose arrow, and kept a faded second row on screen.
 *
 * The main line runs left to right. What a worker also needs stands under it, with an arrow up: the prompt under
 * Gemini, the answer key under the code. Steps 1 to 4 show the reading test, with the line back from the score to the
 * prompt; step 5 shows the judge's path. The boxes this step is about are lit.
 */
type PathBox = { id: string; kind: 'data' | 'work' | 'result'; title: string; note: string }
type Path = { label: string; main: [PathBox, PathBox, PathBox, PathBox]; under: [PathBox | null, PathBox] }

const READING_PATH: Path = {
  label: 'The path of one form',
  main: [
    { id: 'form', kind: 'data', title: 'Scanned form', note: "the patient's paper form" },
    { id: 'read', kind: 'work', title: 'Gemini reads it', note: 'and fills in 46 boxes' },
    { id: 'check', kind: 'work', title: 'Code checks each box', note: 'no AI: the same or not?' },
    { id: 'score', kind: 'result', title: 'Score', note: 'boxes right, boxes wrong' },
  ],
  under: [
    { id: 'prompt', kind: 'data', title: 'Prompt', note: 'the instructions, the one part we change' },
    { id: 'key', kind: 'data', title: 'Answer key', note: 'the same form, typed into the app' },
  ],
}
const JUDGE_PATH: Path = {
  label: 'The path of one summary',
  main: [
    { id: 'typed', kind: 'data', title: 'Typed form', note: "the patient's form in the app" },
    { id: 'write', kind: 'work', title: 'Gemini sums it up', note: 'in four lines' },
    { id: 'judge', kind: 'work', title: 'A second AI judges it', note: 'three yes-or-no questions' },
    { id: 'grades', kind: 'result', title: 'Grades', note: 'yes or no to each question' },
  ],
  under: [null, { id: 'same', kind: 'data', title: 'The same typed form', note: 'what the summary must agree with' }],
}
const LIT: string[][] = [
  ['form', 'read', 'check', 'key'],
  ['score'],
  ['prompt', 'read', 'loop'],
  ['score', 'loop'],
  ['judge', 'same', 'grades'],
]

function PathNode({ node, lit, place }: { node: PathBox; lit: boolean; place: string }) {
  return (
    <div className={`flow-node ${node.kind} ${place}${lit ? ' flow-lit' : ''}`}>
      <span className="flow-node-title">{node.title}</span>
      <span className="flow-node-note">{node.note}</span>
    </div>
  )
}

function PathStrip({ step }: { step: number }) {
  const path = step === 4 ? JUDGE_PATH : READING_PATH
  const lit = LIT[step] ?? []
  const loop = path === READING_PATH
  return (
    <Part title={path.label} tag="Blue: what this step is about">
    <figure className="path-strip" aria-label={`${path.label}. The part this step is about is lit.`}>
      <div className={loop ? 'path' : 'path no-loop'}>
        {path.main.map((node, i) => <PathNode key={node.id} node={node} lit={lit.includes(node.id)} place={`main-${i + 1}`} />)}
        {[1, 2, 3].map((n) => <span key={n} className={`path-arrow right-${n}`} aria-hidden="true" />)}
        {path.under.map((node, i) => node && <PathNode key={node.id} node={node} lit={lit.includes(node.id)} place={`under-${i + 2}`} />)}
        {path.under.map((node, i) => node && <span key={node.id} className={`path-up up-${i + 2}`} aria-hidden="true" />)}
        {loop && <div className={lit.includes('loop') ? 'path-loop lit-loop' : 'path-loop'}><span>Change the prompt, read the same form again, compare the scores</span></div>}
      </div>
      {/* December 16: what the two boxes on the right of the path are, for a class that sees them for the first time. */}
      {loop && (
        <ul className="path-notes">
          <li><b>Code check:</b> the app's own code, not AI, compares every box Gemini filled in with the answer key. Each box is right or wrong.</li>
          <li><b>What counts as right:</b> capitals, extra spaces and the order of ticked boxes do not matter. One wrong letter does.</li>
          <li><b>Answer key:</b> what each box should say. It is the patient's form as typed into the app.</li>
          <li><b>Why we trust it:</b> we typed these records first and made the paper forms from them, so we knew the right answers before any AI read a form.</li>
        </ul>
      )}
    </figure>
    </Part>
  )
}

/** What each step 5 button does, in one sentence above it (December 15, from a call with Husam: "And it's judging what?"). */
const JUDGE_RUNS: { kind: JudgeRunKind; label: string; what: string; cost: string; step: (done: number, total: number) => string }[] = [
  { kind: 'summaries', label: 'Write and judge the 12 summaries', what: 'Gemini writes a short summary of each form, then the judge grades each one against its form with three yes-or-no questions.', cost: '24 calls with your key (12 to write, 12 to judge), about three minutes', step: (d, t) => `Summary ${d} of ${t} written and judged` },
  { kind: 'judge', label: 'Check the judge on the planted mistakes', what: 'The judge grades 18 saved summaries, 6 of them with a mistake written in on purpose, to see if it catches them.', cost: '18 calls with your key, about four minutes', step: (d, t) => `Summary ${d} of ${t} judged` },
]

function JudgeRuns({ runKind, progress, noKey, onRun }: { runKind: RunKind | null; progress: Progress | null; noKey?: boolean; onRun: (kind: JudgeRunKind) => void }) {
  return (
    <Part title="Run it yourself">
    <div className="judge-runs">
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
    </Part>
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
      {!name ? <p className="notice">No saved results yet.</p> : (
        <Part title={`One form: ${name}`} tag={names.length > 1 && (
          <button type="button" className="link dark" onClick={() => setShown((i) => i + 1)}>
            Another form ({(shown % names.length) + 1} of {names.length}) →
          </button>
        )}>
        <div className="hook">
          <div className="hook-scan">
            <span className="scores-label">The paper form</span>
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
        </Part>
      )}
    </section>
  )
}

// ── Step 2 ───────────────────────────────────────────────────────────────────────────────────────
function Baseline({ run, who, forms, patients }: { patients: Patient[] | null; run?: ScanScores; who: string; forms: string[] }) {
  const r = run && best(run)
  const byKey = new Map((run?.misses ?? []).map((m) => [key(m), m]))
  return (
    <section className="step">
      {r ? (
        <>
          <Part title="The score" tag={who}>
          <div className="big-score">
            <strong>{r.matched} <span className="of">of {r.fields}</span></strong>
            <span className="unit">boxes right on the 12 forms · {pct(r.matched, r.fields)}</span>
          </div>
          <p className="step-line">
            <strong>{r.model}</strong> of the {r.fields - r.matched} wrong boxes are the AI's mistakes; a better prompt can try to fix
            those. The other {r.paper} are the paper's: blank, cut off, or written beside the box.
          </p>
          </Part>
          <Part title="Every box, form by form">
          <BoxGrid forms={forms} patients={patients} label="Every box of every form, with the Original prompt" legend={BASELINE_LEGEND}
            cell={(patient, field) => {
              const m = byKey.get(`${patient}|${field}`)
              return { kind: !m ? 'right' : m.whose === 'paper' ? 'paper' : 'ai', miss: m }
            }} />
          </Part>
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
      <Part title="Pick a version and run it">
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
      </Part>
      {!versions ? <p className="muted">Loading the instructions…</p> : (
        <>
          <Part title="What changed from the Original" tag={readVersionName(version)}>
          <div className="prompt-diff">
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
          </Part>
          <Part title={`${version === 'original' ? 'The Original prompt' : 'The new prompt'}, as Gemini receives it`}>
            <pre className="prompt-text" aria-label="The reading instructions, changed lines in green">
              {pickedLines.map((l, i) => (l.trim() && !inOriginal.has(l.trim()) ? <mark key={i} className="added">{l}{'\n'}</mark> : `${l}\n`))}
            </pre>
          </Part>
        </>
      )}
    </section>
  )
}

// ── Step 4 ───────────────────────────────────────────────────────────────────────────────────────
function BeforeAfter({ baseline, chosen, chosenName, picked, forms, patients }: { patients: Patient[] | null; baseline?: ScanScores; chosen?: ScanScores; chosenName: string; picked: ReadVersionKey; forms: string[] }) {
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
      {!b ? <p className="notice">No Original run saved yet.</p> : picked === 'original' ? (
        <p className="notice">Pick a new prompt version in step 3 to compare it with the Original.</p>
      ) : !c ? (
        <p className="notice">{chosenName} has not been run yet. Go to step 3 and press Run.</p>
      ) : (
        <>
          <Part title="The score, before and after" tag={`Original → ${chosenName}`}>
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
          {fixed.length > 0 && <p className="step-line"><strong className="fixed">Fixed:</strong> {some(fixed)}</p>}
          {broke.length > 0 && <p className="step-line"><strong className="broke">Broke:</strong> {some(broke)}</p>}
          </Part>
          <Part title="Every box, form by form">
          <BoxGrid forms={forms} patients={patients} label={`Every box, the Original against ${chosenName}`} legend={COMPARE_LEGEND}
            cell={(patient, field) => {
              const k = `${patient}|${field}`
              const b4 = before.get(k)
              const now = after.get(k)
              return { kind: b4 && now ? 'still' : b4 ? 'fixed' : now ? 'broke' : 'right', miss: now ?? b4 }
            }} />
          </Part>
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
      {!sr && !jr ? <p className="notice">No summary or judge results saved yet.</p> : (
        <Part title="The grades" tag={mine ? 'Your latest run' : "The course's saved run"}>
          <div className="metric-cards">
            {sr && <Metric value={`${sr.answers.supported.yes} of ${sr.summaries}`} label="say only what the form says" />}
            {sr && <Metric value={`${sr.answers.complete.yes} of ${sr.summaries}`} label="leave out nothing important" />}
            {sr && <Metric value={`${sr.answers.no_advice.yes} of ${sr.summaries}`} label="give no advice or diagnosis" />}
            {jr && <Metric value={`${jr.caught} of ${jr.planted}`} label="planted mistakes the judge caught" />}
          </div>
        </Part>
      )}
      <JudgeRuns runKind={runKind} progress={progress} noKey={noKey} onRun={onRun} />
    </section>
  )
}
