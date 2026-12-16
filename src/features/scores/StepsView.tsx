// NEW IN WEEK 8 (December 14). This file did not exist before.
//
// The Scores window as five steps for the class: what we score, the baseline, change the prompt,
// before and after, the judge. December 15 (late night, from a call with Husam: "too complex"): each
// step is now the scoring path at the top with its part lit, two sentences on what we are doing, and
// one main thing. Step 1 is one scanned form beside the boxes the AI got wrong; step 2 one number;
// step 3 the one picker and the one scoring Run button, with exactly what the new prompt changes;
// step 4 a scoreboard; step 5 the judge. December 16: a band names the step you are on, every part of the
// window is a card with its own title (Part), and the diagram at the bottom is gone: one diagram is enough. Every number comes from the
// saved results (your own file and the course's); the only controls that call the model are the Run
// buttons in steps 3 and 5.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { loadPatients } from '../../lib/data'
import { READ_VERSIONS, readVersionName, type ReadVersionKey } from '../../lib/readVersions'
import type { JudgeScores, Patient, ScanMiss, ScanScores, Scores, Skipped, SummaryScores } from '../../lib/types'
import { gradeWords, trustWords, type ScoreWords } from './judgeWords'
import { byReason, compareRuns, missedForms, nameList } from './compareRuns'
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
  /** `skippedOnly` (December 16): send only what the saved run skipped, and add it to that run. */
  run: (version: ReadVersionKey, skippedOnly?: boolean) => void
  runJudge: (kind: JudgeRunKind, skippedOnly?: boolean) => void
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
  /** December 16: the warning's button. It runs that version, and shows step 3, where the progress is. */
  function runAgain(which: ReadVersionKey, skippedOnly: boolean) {
    setVersion(which)
    goTo(2)
    run(which, skippedOnly)
  }
  const warning = { busy, noKey, onRun: runAgain }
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
      {step === 2 && !running && <RunWarning run={version === 'original' ? own.Original : chosen} {...warning} />}
      {step === 3 && <RunWarning run={baseline} {...warning} />}
      {step === 3 && <RunWarning run={chosen} {...warning} />}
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
    </div>
  )
}

// ── December 16: a run that could not read every form says so, at the top of steps 3 and 4 ─────────
/** Who was skipped and why, one line a reason. */
function SkippedList({ skipped, verb }: { skipped: Skipped[]; verb: string }) {
  return <>{byReason(skipped).map(({ why, names }) => <p key={why}><b>{verb}:</b> {nameList(names)}. <b>Why:</b> {why}</p>)}</>
}

const rerunLabel = (count: number, thing: string) => `Rerun the ${count} skipped ${count === 1 ? thing : thing === 'summary' ? 'summaries' : `${thing}s`}`
const rerunNote = (count: number, thing: string) => (count === 1 ? `This sends only the ${thing} that wasn't processed and adds it to this run.` : `This sends only the ${count} that weren't processed and adds them to this run.`)

/** Nothing when the run read every form. Otherwise: do not trust it, what was missed and why, and a button to run it again. */
function RunWarning({ run, busy, noKey, onRun }: { run?: ScanScores; busy: boolean; noKey?: boolean; onRun: (version: ReadVersionKey, skippedOnly: boolean) => void }) {
  if (!run) return null
  const { count, total, skipped, named } = missedForms(run)
  if (count === 0) return null
  const name = readVersionName(run.version)
  const version = READ_VERSIONS.find((v) => v.name === name)?.key ?? 'original'
  return (
    <div className="notice warn run-warning" role="alert">
      <strong>This run was not complete. Don't trust its result.</strong>
      <p>The {name} run read {total - count} of the {total} forms, so its total is too low.</p>
      <SkippedList skipped={skipped} verb="Not read" />
      {!named && <p>This run was saved before the app kept the names of skipped forms, so we can't say which ones.</p>}
      <div className="run-warning-foot">
        <button type="button" className="primary small" disabled={busy || noKey} title={noKey ? 'Add a Gemini key in Settings first' : undefined} onClick={() => onRun(version, named)}>{named ? rerunLabel(count, 'form') : `Run ${name} again`}</button>
        <span>{named ? rerunNote(count, 'form') : `All ${total} forms, ${total} calls, about two minutes.`} If Google was busy, wait a minute first.</span>
      </div>
    </div>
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
 * The path at the top of every step: what happens to ONE form, with no totals; the totals are in the steps. Redrawn December 16, because the first version hid the answer key in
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
      {!loop && (
        <ul className="path-notes">
          <li><b>The judge:</b> a second AI model. It reads the typed form and the summary, and answers three questions with yes or no.</li>
          <li><b>The three questions:</b> does the summary say only what is on the form? Does it keep the important facts, such as the medicines and allergies? Is it free of advice and diagnosis?</li>
        </ul>
      )}
    </figure>
    </Part>
  )
}

/** What each step 5 button does, in one sentence above it (December 15, from a call with Husam: "And it's judging what?"). */
const JUDGE_RUNS: { kind: JudgeRunKind; label: string; what: string; why: string; cost: string; step: (done: number, total: number) => string }[] = [
  { kind: 'summaries', label: 'Write and judge the 12 summaries', what: 'Gemini writes a short summary of each form, then the judge grades each one against its form with three yes-or-no questions.', why: 'there are many good ways to write a summary, so there is no answer key for code to check it against. A second AI can read it and judge.', cost: '24 calls with your key (12 to write, 12 to judge), about three minutes', step: (d, t) => `Summary ${d} of ${t} written and judged` },
  { kind: 'judge', label: 'Check the judge on the planted mistakes', what: 'the judge grades 18 saved summaries, 6 of them with a mistake written in on purpose, to see if it catches them.', why: 'the judge is an AI too and can be wrong, so we test it before we trust its grades.', cost: '18 calls with your key, about four minutes', step: (d, t) => `Summary ${d} of ${t} judged` },
]

/**
 * At the top of every part of the window: what it does or shows, and why it is there (December 16: Husam, "it doesn't
 * truly say why and what we're doing"). `shows` is for a part you look at; without it the part is one where you press Run.
 */
function WhatAndWhy({ what, why, next, shows }: { what: string; why: string; next?: string; shows?: boolean }) {
  return (
    <div className="what-why">
      <p><b>{shows ? 'What this shows:' : 'What we do:'}</b> {what}</p>
      <p><b>Why:</b> {why}</p>
      {next && <p><b>Next:</b> {next}</p>}
    </div>
  )
}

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
            <WhatAndWhy what={r.what} why={r.why} />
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
            {going && progress?.kind === r.kind && !!progress.skipped?.length && (
              <div className="notice warn run-warning" role="status"><SkippedList skipped={progress.skipped} verb="Skipped so far" /></div>
            )}
          </div>
        )
      })}
      {noKey && <p className="muted">These buttons need a Gemini key. Add one in Settings first.</p>}
    </div>
    </Part>
  )
}

/** One step 5 score: the question, the number, what the judge checked and what the number means. */
function Metric({ value, title, checked, means }: ScoreWords) {
  return (
    <div className="metric">
      <h5>{title}</h5>
      <strong>{value}</strong>
      <p><b>What was checked:</b> {checked}</p>
      <p><b>What it means:</b> {means}</p>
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
        <WhatAndWhy shows
          what={`one paper form, and beside it the boxes the AI got wrong on it. The marked letters are where the two answers differ.${names.length > 1 ? ' Press Another form to see the next one.' : ''}`}
          why="a wrong answer can look just as neat as a right one. Checking it against the answer key is how we find it." />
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
          <WhatAndWhy shows
            what={`how many of the ${r.fields} boxes the AI read correctly. That is ${r.forms} forms with ${Math.round(r.fields / r.forms)} boxes each.`}
            why="this is our starting point. Without it, we could not tell if a new prompt helped." />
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
          <WhatAndWhy shows
            what="each row is one form, and each small square is one box on it."
            why="the score says how many boxes are wrong; this shows where. The same color down a column means the same box goes wrong on many forms." />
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
      <WhatAndWhy
        what="pick a version of the prompt and press Run. Gemini reads the same 12 forms with that prompt, and code checks every box again."
        why="we want to know if a better prompt gives better answers. Only the prompt changes, so the comparison with the Original is fair."
        next="step 4 shows which boxes the new prompt fixed, and which it broke." />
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
      {running && !!progress?.skipped?.length && (
        <div className="notice warn run-warning" role="status">
          <SkippedList skipped={progress.skipped} verb="Skipped so far" />
          <p>The run goes on with the other forms, but it will not be complete.</p>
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
                <WhatAndWhy shows
                  what={`the lines this version adds to the Original prompt, in green, and any it takes out, crossed out.${version === 'example' ? ' This version also sends Gemini a picture of the sample form.' : ''}`}
                  why="this is the only difference between the two prompts, so it is what we are testing." />
                {picked && <p className="prompt-diff-about">{picked.name}: {picked.about}</p>}
                {added.map((l, i) => <p key={`a${i}`} className="diff-line added"><b>+ added</b>{l.trim()}</p>)}
                {removed.map((l, i) => <p key={`r${i}`} className="diff-line removed"><b>− removed</b><s>{l.trim()}</s></p>)}
                {added.length === 0 && removed.length === 0 && <p className="muted">No line differs from the Original.</p>}
              </>
            )}
          </div>
          </Part>
          <Part title={`${version === 'original' ? 'The Original prompt' : 'The new prompt'}, as Gemini receives it`}>
            <WhatAndWhy shows
              what={`all the instructions Gemini gets with every form.${version === 'original' ? '' : ' The green lines are the new ones.'}`}
              why="the prompt is the only thing we change. The AI model, the forms and the checks stay the same." />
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
  // December 16: only the forms both runs read are compared, so a skipped form is never counted as fixed.
  const both = baseline && chosen && compareRuns(baseline, chosen)
  const delta = both ? both.after - both.before : 0
  const { fixed, broke } = both ?? { fixed: [], broke: [] }
  const before = new Map((baseline?.misses ?? []).map((m) => [key(m), m]))
  const after = new Map((chosen?.misses ?? []).map((m) => [key(m), m]))
  const left = new Set([baseline, chosen].flatMap((s) => (s ? missedForms(s).skipped.map((f) => f.name) : [])))
  const name = (m: Miss) => `${possessive(m.patient)} ${box(m.field)}`
  const some = (ms: Miss[]) => `${ms.slice(0, 3).map(name).join(', ')}${ms.length > 3 ? `, and ${ms.length - 3} more` : ''}.`
  return (
    <section className="step">
      {!baseline ? <p className="notice">No Original run saved yet.</p> : picked === 'original' ? (
        <p className="notice">This step compares two prompts. Pick a new version in step 3 to compare it with the Original.</p>
      ) : !chosen ? (
        <p className="notice">{chosenName} has not been run yet. Go to step 3 and press Run. Then this step shows which boxes it fixed and which it broke.</p>
      ) : !both ? (
        <p className="notice">There is no fair comparison to show. We don't know which forms were skipped, so a skipped form could look fixed. Run it again to compare all the forms.</p>
      ) : both.forms === 0 ? (
        <p className="notice">No form was read in both runs, so there is nothing to compare. Run it again.</p>
      ) : (
        <>
          <Part title="The score, before and after" tag={`Original → ${chosenName}`}>
          <WhatAndWhy shows
            what="the same forms scored twice: with the Original prompt, then with the new one."
            why="a new prompt can fix some boxes and break others, and the total alone would hide that. So look at Fixed and Broke too." />
          {left.size > 0 && <p className="step-line"><strong>Only the {both.forms} forms both runs read are compared.</strong> Left out: {nameList([...left])}. So these numbers are out of {both.boxes} boxes, on both sides.</p>}
          <div className="scoreboard">
            <div className="board-box">
              <span className="scores-label">Boxes right: Original → {chosenName}</span>
              <strong>{both.before} → {both.after}</strong>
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
          <WhatAndWhy shows
            what="each row is one form, and each small square is one box on it. The color says what the new prompt changed."
            why="it shows where the new prompt helped and where it hurt." />
          <BoxGrid forms={forms.filter((f) => !left.has(f))} patients={patients} label={`Every box, the Original against ${chosenName}`} legend={COMPARE_LEGEND}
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
/** December 16: step 5's rerun button, for the skipped summaries only. (A command's run over all visits, --all, has no button.) */
function RerunSkipped({ count, thing, busy, noKey, onRun }: { count: number; thing: string; busy: boolean; noKey?: boolean; onRun: () => void }) {
  return (
    <div className="run-warning-foot">
      <button type="button" className="primary small" disabled={busy || noKey} title={noKey ? 'Add a Gemini key in Settings first' : undefined} onClick={onRun}>{rerunLabel(count, thing)}</button>
      <span>{rerunNote(count, thing)}</span>
    </div>
  )
}

/** One set of numbers: yours once you have run it, the course's until then. */
function Judge({ course, own, runKind, progress, noKey, onRun }: { course: Scores; own: Scores; runKind: RunKind | null; progress: Progress | null; noKey?: boolean; onRun: (kind: JudgeRunKind, skippedOnly?: boolean) => void }) {
  const mine = !!(own.summaries || own.judge)
  // December 16: a rerun of the course's skipped summary is saved as yours and keeps the course run's date.
  const finished = !!own.summaries && own.summaries.at === course.summaries?.at && !own.judge
  const summaries: SummaryScores | undefined = mine ? own.summaries ?? course.summaries : course.summaries
  const judge: JudgeScores | undefined = mine ? own.judge ?? course.judge : course.judge
  const sr = summaries?.runs[summaries.runs.length - 1]
  const jr = judge?.runs[judge.runs.length - 1]
  return (
    <section className="step">
      {!sr && !jr ? <p className="notice">No summary or judge results saved yet.</p> : (
        <Part title="The grades" tag={finished ? "The course's run, finished by you" : mine ? 'Your latest run' : "The course's saved run"}>
          <WhatAndWhy shows
            what={`a second AI, the judge, read each summary next to its form and answered three yes-or-no questions. The last score is a test of the judge itself.${sr && sr.summaries < 12 && !sr.skipped?.length ? ` This run has ${sr.summaries} summaries, not 12, because a call to the AI failed.` : ''}${jr && (jr.skipped?.length ?? jr.cost.failed) > 0 ? ` In that test, ${jr.skipped?.length ?? jr.cost.failed} of the 18 could not be checked.` : ''}`}
            why="a low score tells us what to fix in the summaries. The judge's own test tells us if we can believe the scores." />
          {[...(sr?.skipped ?? []), ...(jr?.skipped ?? [])].length > 0 && (
            <div className="notice warn run-warning" role="alert">
              <strong>Not complete. Don't trust these numbers yet.</strong>
              {sr?.skipped && <SkippedList skipped={sr.skipped} verb="Not graded" />}
              {!!sr?.skipped?.length && sr.summaries + sr.skipped.length === 12 && <RerunSkipped count={sr.skipped.length} thing="summary" busy={runKind !== null} noKey={noKey} onRun={() => onRun('summaries', true)} />}
              {jr?.skipped && <SkippedList skipped={jr.skipped} verb="Not checked by the judge" />}
              {!!jr?.skipped?.length && jr.skipped.every((s) => s.no) && <RerunSkipped count={jr.skipped.length} thing="judge check" busy={runKind !== null} noKey={noKey} onRun={() => onRun('judge', true)} />}
            </div>
          )}
          <div className="metric-cards explained">
            {sr && gradeWords(sr).map((w) => <Metric key={w.title} {...w} />)}
            {jr && <Metric {...trustWords(jr)} />}
          </div>
        </Part>
      )}
      <JudgeRuns runKind={runKind} progress={progress} noKey={noKey} onRun={onRun} />
    </section>
  )
}
