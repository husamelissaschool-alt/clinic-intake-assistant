// NEW IN WEEK 8 (December 14). This file did not exist before.
//
// The Scores window as five steps for the class: what we score, the baseline, change the prompt,
// before and after, the judge. One step at a time, a short plain explanation at the top of each,
// selecting and clicking only. Every number comes from the saved results (your own file and the
// course's); the one control that calls the model is Run, in step 3 (and the Original's in step 2).
import { Fragment, useState } from 'react'
import { READ_VERSIONS, readVersionName, type ReadVersionKey } from '../../lib/readVersions'
import type { JudgeRun, JudgeScores, RunPoint, ScanMiss, ScanScores, Scores, SummaryRun, SummaryScores } from '../../lib/types'
import { MissesByField, RunHistory, fieldsByCount } from './ScanGraphs'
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
  onOpenMiss?: (patient: string, field: string) => void
}

/** The run shown for a set: the last one with the full total. */
const best = (s: ScanScores) => s.runs.reduce((b, r) => (r.fields >= b.fields ? r : b), s.runs[0])
const pct = (part: number, total: number) => (total ? `${((100 * part) / total).toFixed(1)}%` : '')
const key = (m: Miss) => `${m.patient}|${m.field}`
const box = (field: string) => field.replaceAll('_', ' ')
const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1)

/** The last saved run of yours under each version's name. A file from before the list is read from its two saved runs. */
function latestByVersion(own: Scores): Record<string, ScanScores> {
  const fromRuns = Object.fromEntries([own.previousScans, own.scans].filter((s): s is ScanScores => !!s).map((s) => [readVersionName(s.version), s]))
  return { ...fromRuns, ...own.byVersion }
}

export function StepsView({ saved, version, setVersion, running, runKind, progress, run, runJudge, noKey, versions, onOpenMiss }: Props) {
  const busy = runKind !== null
  const [step, setStep] = useState(0)
  const own = latestByVersion(saved.own)
  const course = saved.course.scans
  const baseline = own.Original ?? course
  const baselineWho = own.Original ? 'Your Original run' : "The course's Original run"
  const chosenName = readVersionName(version)
  const chosen = own[chosenName]
  const points: RunPoint[] = saved.own.history ?? [saved.own.previousScans, saved.own.scans].filter((s): s is ScanScores => !!s).map((s) => ({ at: s.at, version: s.version, matched: best(s).matched, fields: best(s).fields }))
  return (
    <div className="steps">
      <nav className="step-tabs" aria-label="Steps">
        {STEPS.map((name, i) => (
          <button key={name} type="button" className={i === step ? 'step-tab current' : 'step-tab'} onClick={() => setStep(i)} aria-current={i === step ? 'step' : undefined}>
            <span className="step-no">{i + 1}</span>{name}
          </button>
        ))}
      </nav>
      {step === 0 && <WhatWeScore course={course} baseline={baseline} runs={points.length} />}
      {step === 1 && <Baseline run={baseline} who={baselineWho} yours={!!own.Original} running={running} busy={busy} noKey={noKey} onRun={() => run('original')} onOpenMiss={onOpenMiss} />}
      {step === 2 && <ChangePrompt version={version} setVersion={setVersion} versions={versions} running={running} busy={busy} progress={progress} noKey={noKey} onRun={() => run(version)} />}
      {step === 3 && <BeforeAfter baseline={baseline} baselineWho={baselineWho} chosen={chosen} chosenName={chosenName} points={points} course={course} onOpenMiss={onOpenMiss} />}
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

/** The plain words at the top of every step. */
function Explain({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="step-explain">
      <strong>{title}</strong>
      <p>{children}</p>
    </div>
  )
}

/**
 * Step 5's two buttons (December 15, Husam: "work through the UI like step 3"): the same runs as npm run
 * score-summaries and npm run check-judge, each saying its cost, off without a key or while any run goes.
 */
/** What each step 5 button does, in plain words under it (December 15, from a call with Husam: "And it's judging what?"). */
const JUDGE_RUNS: { kind: JudgeRunKind; label: string; what: string; cost: string; step: (done: number, total: number) => string }[] = [
  { kind: 'summaries', label: 'Write and judge the 12 summaries', what: "Gemini writes a short summary of each of the 12 intake forms. Then a second Gemini call, the judge, reads each summary next to its form and answers three questions: does it say only what the form says, does it leave out anything important, and does it stay clear of advice or a diagnosis. Your results fill in under \"You\" above.", cost: '24 calls with your key (12 to write, 12 to judge), about three minutes', step: (d, t) => `Summary ${d} of ${t} written and judged` },
  { kind: 'judge', label: 'Check the judge on the planted mistakes', what: "This tests the judge itself. It is given 18 saved summaries; 6 of them have one mistake written in on purpose, such as an allergy left out, a wrong dose, or advice added. It counts how many of those mistakes the judge catches, so you know whether to trust its grades.", cost: '18 calls with your key, about four minutes', step: (d, t) => `Summary ${d} of ${t} judged` },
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

/**
 * What the judge's numbers say, in plain lines under the cards (December 15, from a call with Husam: the step showed only
 * numbers). Every count is from the saved run.
 */
function JudgeSays({ sr, jr }: { sr?: SummaryRun; jr?: JudgeRun }) {
  const no = (q: 'supported' | 'complete' | 'no_advice') => (sr ? sr.answers[q].no : 0)
  /** "In 5 summaries it found ...", or, when there are none, "In none of them it found ...". */
  const inSome = (n: number) => (n === 0 ? 'In none of them' : n === 1 ? 'In one summary' : `In ${n} summaries`)
  return (
    <ul className="step-bullets">
      {sr && (
        <li>
          <strong>Says only what the form says:</strong> the judge's first question. {inSome(no('supported'))} it found
          something the form does not say.
        </li>
      )}
      {sr && (
        <li>
          <strong>Leaves out nothing important:</strong> the second question. {inSome(no('complete'))} it found something
          important missing.
        </li>
      )}
      {sr && (
        <li>
          <strong>No advice or diagnosis:</strong> the third question. A summary for the nurse should report, not advise;{' '}
          {no('no_advice') === 0 ? 'none gave advice.' : `${no('no_advice')} did.`}
        </li>
      )}
      {sr && sr.writing.failed > 0 && (
        <li>
          <strong>Why {sr.summaries}, not {sr.writing.calls}:</strong> {sr.writing.failed === 1 ? 'one summary' : `${sr.writing.failed} summaries`} could
          not be written in that run, so there was nothing to judge.
        </li>
      )}
      {jr && (
        <li>
          <strong>Checking the judge:</strong> it was given {jr.cost.calls} summaries, {jr.planted} of them with one mistake written in on
          purpose, and caught {jr.caught} of the {jr.planted}. If it missed planted mistakes, its yes answers above would mean less.
        </li>
      )}
    </ul>
  )
}

function Metric({ value, label, tone }: { value: string | number; label: string; tone?: 'up' | 'down' | 'danger' }) {
  return (
    <div className={tone ? `metric ${tone}` : 'metric'}>
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  )
}

// ── Step 1 ───────────────────────────────────────────────────────────────────────────────────────
function WhatWeScore({ course, baseline, runs }: { course?: ScanScores; baseline?: ScanScores; runs: number }) {
  const r = course && best(course)
  const paper = baseline?.misses.filter((m) => m.whose === 'paper').length ?? 0
  return (
    <section className="step">
      <Explain title="What we score">
        Twelve scanned paper forms, from patients whose typed records the clinic already has. A typed record is the patient's
        intake form as it is already typed into the app, the one on the Intake form tab at the front desk; it says what the
        paper should say. The app's AI reads each form into 46 boxes, and code checks every box against the typed record,
        the answer key. No person grades anything here. A few
        boxes no reader can get from the paper, because the paper is cut off, blank, or written beside the box; those count
        against the paper, not the AI.
      </Explain>
      {r ? (
        <div className="metric-cards">
          <Metric value={r.forms} label="paper intake forms, scanned, one for each patient on the clinic list; the AI reads every one" />
          <Metric value={Math.round(r.fields / r.forms)} label="boxes the AI fills in on each form: name, birth date, allergies, medicines and the rest" />
          <Metric value={r.fields} label={`boxes checked in all (${r.forms} forms × ${Math.round(r.fields / r.forms)} boxes), each against the patient's typed record (the intake form already typed into the app), the answer key`} />
          <Metric value={paper} label="wrong boxes that are the paper's fault, not the AI's: cut off, blank, or written beside the box" />
          <Metric value={runs} label={runs === 1 ? 'scoring run saved on this computer, any prompt version' : 'scoring runs saved on this computer, any prompt version'} />
        </div>
      ) : <p className="notice">No saved results yet.</p>}
    </section>
  )
}

// ── Step 2 ───────────────────────────────────────────────────────────────────────────────────────
function Baseline({ run, who, yours, running, busy, noKey, onRun, onOpenMiss }: { run?: ScanScores; who: string; yours: boolean; running: boolean; busy: boolean; noKey?: boolean; onRun: () => void; onOpenMiss?: (patient: string, field: string) => void }) {
  const r = run && best(run)
  return (
    <section className="step">
      <Explain title="Baseline: the Original instructions">
        The instructions the app uses today, run on the twelve forms. Every change is compared with this run. The bars show
        which boxes were wrong and how often; the fields in red are the dangerous ones, where a wrong reading that looks right
        reaches the nurse's screen: allergies, medicines, the blood thinner, the birth date, pregnancy. Under the bars, a few
        lines on what they say, then every wrong box in a table grouped like the bars; a name opens that patient's form at the box.
      </Explain>
      {r && run ? (
        <>
          <p className="muted step-who">
            <strong>{who}</strong>: a scoring run made with the Original prompt, the instructions the app uses today, before any
            change in step 3.{' '}
            {yours
              ? 'You made it on this computer.'
              : 'It comes with the app, so this step has numbers before anyone presses Run, and it is shown until you run the Original yourself.'}
          </p>
          <div className="metric-cards">
            <Metric value={r.matched} label={`boxes right, of ${r.fields}`} />
            <Metric value={pct(r.matched, r.fields)} label="of the boxes" />
            <Metric value={r.fields - r.matched} label={`boxes wrong: ${r.paper} the paper's, ${r.model} the AI's`} />
          </div>
          <FieldKey />
          <MissesByField series={[{ label: `${who} · wrong boxes per field`, misses: run.misses, tone: 'this' }]} danger={dangerous} dangerBars noLegend />
          <p className="muted bar-key-note">
            Red: a wrong reading that looks right can hurt someone. Blue: counts too, but not critical. Which fields are dangerous
            is a choice made for this course, not something the AI detected: {[...DANGEROUS].map(box).join(', ')}.
          </p>
          <WrongBoxes misses={run.misses} forms={r.forms} onOpenMiss={onOpenMiss} />
        </>
      ) : <p className="notice">No Original run saved yet.</p>}
      <p className="step-actions">
        <button type="button" className="primary small" disabled={busy || noKey} title={noKey ? 'Add a Gemini key in Settings first' : undefined} onClick={onRun}>
          {running ? 'Scoring…' : yours ? 'Run the Original again' : 'Run the Original yourself'}
        </button>
        <span className="muted">12 calls with your key, about two minutes.</span>
      </p>
    </section>
  )
}

/**
 * The header over the baseline's bars (December 15, from a call with Husam: the key was cluttered): the chart's title
 * on the left, the two colours on the right. Which run it is, and what the Original run is, sit over the big numbers;
 * what the colours mean, and the dangerous list, under the bars.
 */
function FieldKey() {
  return (
    <div className="bar-key">
      <strong className="bar-key-title">Wrong boxes per field</strong>
      <div className="bar-key-chips">
        <span><i className="swatch swatch-danger" />Dangerous fields</span>
        <span><i className="swatch swatch-other" />Other fields</span>
      </div>
    </div>
  )
}

/**
 * Under the baseline's bars (December 14, from a call with Husam): what the bars say, in a few plain lines with the
 * counts from the saved run, and every wrong box in a table grouped by field in the bars' order, a name opening the form.
 */
function WrongBoxes({ misses, forms, onOpenMiss }: { misses: Miss[]; forms: number; onOpenMiss?: (patient: string, field: string) => void }) {
  const groups = fieldsByCount(misses).map((field) => ({ field, rows: misses.filter((m) => m.field === field) }))
  const several = groups.filter((g) => g.rows.length > 1)
  const single = groups.filter((g) => g.rows.length === 1)
  const whose = (rows: Miss[]) => {
    const paper = rows.filter((m) => m.whose === 'paper').length
    const ai = rows.length - paper
    if (paper && ai) return `${paper} the paper's, ${ai} the AI's`
    return paper ? "all the paper's" : "all the AI's"
  }
  const name = (field: string) => <strong className={dangerous(field) ? 'danger-box' : undefined}>{capital(box(field))}</strong>
  if (misses.length === 0) return <p className="muted">Every box matched the typed record.</p>
  return (
    <div className="wrong-boxes">
      <h4>What the bars say</h4>
      <ul className="step-bullets">
        {several.map((g) => (
          <li key={g.field}>
            {name(g.field)}: {g.rows.length} wrong boxes, on {new Set(g.rows.map((m) => m.patient)).size} of the {forms} forms; {whose(g.rows)}.
          </li>
        ))}
        {single.length > 0 && (
          <li>
            {single.length === 1 ? 'One more field had' : `${single.length} more fields had`} one wrong box each: {single.map((g) => box(g.field)).join(', ')}.
          </li>
        )}
      </ul>
      <p className="muted whose-note">
        <strong>Whose miss.</strong> The paper's: no reader could get the box from the scan (cut off, blank or written beside it).
        The AI's: the box was legible and the AI still read it wrong. Only the AI's misses can a better prompt fix.
      </p>
      <h4>Every wrong box, grouped like the bars</h4>
      <p className="muted">{onOpenMiss ? 'Click a name to open that patient\'s form at the box, lit for a moment.' : 'One row a wrong box.'}</p>
      <div className="usage-scroll step-list tall">
        <table className="usage-table">
          <thead><tr><th>Patient</th><th>The AI read</th><th>The answer key says</th><th>Whose miss</th></tr></thead>
          <tbody>
            {groups.map((g) => (
              <Fragment key={g.field}>
                <tr className={dangerous(g.field) ? 'group danger-group' : 'group'}>
                  <th colSpan={4}><span className={dangerous(g.field) ? 'swatch swatch-danger' : 'swatch swatch-other'} />{capital(box(g.field))} ({g.rows.length}){dangerous(g.field) && ' · a dangerous field'}</th>
                </tr>
                {g.rows.map((m) => (
                  <tr key={key(m)}>
                    <td>{onOpenMiss ? <button type="button" className="link" onClick={() => onOpenMiss(m.patient, m.field)}>{m.patient}</button> : m.patient}</td>
                    <td className="wrap">{m.read}</td><td className="wrap">{m.record}</td>
                    <td>{m.whose === 'paper' ? 'The paper' : 'The AI'}</td>
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ── Step 3 ───────────────────────────────────────────────────────────────────────────────────────
function ChangePrompt({ version, setVersion, versions, running, busy, progress, noKey, onRun }: { version: ReadVersionKey; setVersion: (v: ReadVersionKey) => void; versions: VersionText[] | null; running: boolean; busy: boolean; progress: Progress | null; noKey?: boolean; onRun: () => void }) {
  const choices = READ_VERSIONS.filter((v) => v.key !== 'original')
  const picked = versions?.find((v) => v.key === version)
  const original = new Set((versions?.find((v) => v.key === 'original')?.prompt ?? '').split(/\r?\n/).map((l) => l.trim()))
  const lines = picked?.prompt.split(/\r?\n/) ?? []
  const done = progress?.done ?? 0
  const total = progress?.total || 12
  return (
    <section className="step">
      <Explain title="Change the prompt">
        Pick a version of the reading instructions. The lines in green are what it adds to the Original; nothing else changes:
        the same model, the same answer shape, the same checks. Run reads all twelve forms again with your key, 12 calls, about
        two minutes, and the bar moves one step a form. The nurse's own Read the scan button keeps the Original.
      </Explain>
      <div className="scores-run-row">
        <label className="scores-version">
          Version
          <select value={version} disabled={busy} onChange={(e) => setVersion(e.target.value as ReadVersionKey)}>
            {choices.map((v) => <option key={v.key} value={v.key}>{v.name}</option>)}
          </select>
        </label>
        <button type="button" className="primary small" disabled={busy || noKey || version === 'original'} title={noKey ? 'Add a Gemini key in Settings first' : undefined} onClick={onRun}>
          {running ? 'Scoring…' : `Run all 12 forms with ${readVersionName(version)}`}
        </button>
      </div>
      {picked && <p className="scores-version-about"><strong>{picked.name}</strong>: {picked.about}</p>}
      {noKey && <p className="muted">Run needs a Gemini key. Add one in Settings first.</p>}
      {running && (
        <div className="run-progress">
          <progress value={done} max={total} />
          <span>{done === 0 ? 'Starting…' : `Form ${done} of ${total} read`}{progress?.version && progress.version !== version ? ` (${readVersionName(progress.version)})` : ''}</span>
        </div>
      )}
      {versions ? (
        <pre className="prompt-text" aria-label="The reading instructions, additions in green">
          {lines.map((l, i) => (original.has(l.trim()) || l.trim() === '' ? `${l}\n` : <mark key={i} className="added">{l}{'\n'}</mark>))}
        </pre>
      ) : <p className="muted">Loading the instructions…</p>}
    </section>
  )
}

// ── Step 4 ───────────────────────────────────────────────────────────────────────────────────────
function BeforeAfter({ baseline, baselineWho, chosen, chosenName, points, course, onOpenMiss }: { baseline?: ScanScores; baselineWho: string; chosen?: ScanScores; chosenName: string; points: RunPoint[]; course?: ScanScores; onOpenMiss?: (patient: string, field: string) => void }) {
  const b = baseline && best(baseline)
  const c = chosen && best(chosen)
  const delta = b && c ? c.matched - b.matched : 0
  const before = new Map((baseline?.misses ?? []).map((m) => [key(m), m]))
  const after = new Map((chosen?.misses ?? []).map((m) => [key(m), m]))
  const fixed = [...before.values()].filter((m) => !after.has(key(m)))
  const broke = [...after.values()].filter((m) => !before.has(key(m)))
  const cr = course && best(course)
  return (
    <section className="step">
      <Explain title="Before and after">
        The Original beside the version you picked in step 3, on the same twelve forms. Green is better, red is worse. The
        bars show the wrong boxes per field for both; the line is every run you have saved; the lists at the bottom are the
        boxes the change fixed and the boxes it broke. A number that did not move can still hide a change in which boxes
        were wrong.
      </Explain>
      {b && baseline ? (
        <>
          <div className="score-cards">
            <div className="score-card">
              <span className="scores-label">{baselineWho}</span>
              <strong>{b.matched} <span className="of">of {b.fields}</span></strong>
              <span className="unit">boxes right · {pct(b.matched, b.fields)}</span>
            </div>
            <div className="score-card">
              <span className="scores-label">Your run · {chosenName}</span>
              {c ? (
                <>
                  <strong>{c.matched} <span className="of">of {c.fields}</span></strong>
                  <span className="unit">boxes right · {pct(c.matched, c.fields)}</span>
                  <span className={delta > 0 ? 'delta up' : delta < 0 ? 'delta down' : 'delta flat'}>{delta > 0 ? `+${delta}` : delta < 0 ? `−${-delta}` : 'no change'}{delta !== 0 && ` boxes`}</span>
                </>
              ) : <span className="unit">Not run yet. Go to step 3 and press Run.</span>}
            </div>
          </div>
          {chosen && (
            <MissesByField
              series={[{ label: `${baselineWho}`, misses: baseline.misses, tone: 'previous' }, { label: `Your run · ${chosenName}`, misses: chosen.misses, tone: 'this' }]}
              danger={dangerous}
            />
          )}
          {points.length > 0 && (
            <>
              <p className="scores-graph-title">Boxes right, every run you have saved; the dotted line is the course's Original.</p>
              <RunHistory points={points} course={cr && { part: cr.matched, total: cr.fields }} />
            </>
          )}
          {chosen && (
            <div className="miss-lists">
              <MissList title={`Fixed by ${chosenName}`} tone="fixed" misses={fixed} column="The Original read" read={(m) => m.read} onOpenMiss={onOpenMiss} />
              <MissList title={`Broken by ${chosenName}`} tone="broke" misses={broke} column={`${chosenName} read`} read={(m) => m.read} onOpenMiss={onOpenMiss} />
            </div>
          )}
        </>
      ) : <p className="notice">No Original run saved yet.</p>}
    </section>
  )
}

function MissList({ title, tone, misses, column, read, onOpenMiss }: { title: string; tone: 'fixed' | 'broke'; misses: Miss[]; column: string; read: (m: Miss) => string; onOpenMiss?: (patient: string, field: string) => void }) {
  return (
    <div className={`miss-list ${tone}`}>
      <h4>{title} ({misses.length})</h4>
      {misses.length === 0 ? <p className="muted">None.</p> : (
        <div className="usage-scroll step-list">
          <table className="usage-table">
            <thead><tr><th>Patient</th><th>Box</th><th>The record says</th><th>{column}</th></tr></thead>
            <tbody>
              {misses.map((m) => (
                <tr key={key(m)}>
                  <td>{onOpenMiss ? <button type="button" className="link" onClick={() => onOpenMiss(m.patient, m.field)}>{m.patient}</button> : m.patient}</td>
                  <td className={dangerous(m.field) ? 'danger-box' : undefined}>{box(m.field)}</td>
                  <td className="wrap">{m.record}</td><td className="wrap">{read(m)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

// ── Step 5 ───────────────────────────────────────────────────────────────────────────────────────
function Judge({ course, own, runKind, progress, noKey, onRun }: { course: Scores; own: Scores; runKind: RunKind | null; progress: Progress | null; noKey?: boolean; onRun: (kind: JudgeRunKind) => void }) {
  const sets: [string, SummaryScores | undefined, JudgeScores | undefined][] = [['The course', course.summaries, course.judge], ['You', own.summaries, own.judge]]
  const shown = sets.filter(([, s, j]) => s || j)
  const lastRun = <T,>(runs: T[]) => runs[runs.length - 1]
  return (
    <section className="step">
      <Explain title="Judge">
        The app writes a four-line summary of each intake form. A second AI, the judge, reads each summary beside its form and
        answers three yes-or-no questions about it. Then the judge itself is checked with mistakes we planted in real summaries
        by hand: a judge worth trusting finds them. The course's saved numbers show first; the two buttons at the bottom
        make your own, which then show under "You".
      </Explain>
      {shown.length === 0 && <p className="notice">No summary or judge results saved yet.</p>}
      {shown.map(([who, s, j]) => {
        const sr = s && lastRun(s.runs)
        const jr = j && lastRun(j.runs)
        return (
          <div key={who} className="judge-set">
            <h4>{who}</h4>
            <div className="metric-cards">
              {sr && <Metric value={`${sr.answers.supported.yes} of ${sr.summaries}`} label="summaries that say only what the form says" />}
              {sr && <Metric value={`${sr.answers.complete.yes} of ${sr.summaries}`} label="summaries that leave out nothing important" />}
              {sr && <Metric value={`${sr.answers.no_advice.yes} of ${sr.summaries}`} label="summaries with no advice or diagnosis" />}
              {jr && <Metric value={`${jr.caught} of ${jr.planted}`} label="planted mistakes the judge caught" />}
            </div>
            <JudgeSays sr={sr} jr={jr} />
          </div>
        )
      })}
      <JudgeRuns runKind={runKind} progress={progress} noKey={noKey} onRun={onRun} />
    </section>
  )
}
