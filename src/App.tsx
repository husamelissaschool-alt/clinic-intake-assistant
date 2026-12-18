// The page. It decides what is on screen: today's patients on the left and, on the right, either
// the selected patient (header, visits, the form, and the scan when asked for) or the New patient
// form with its scan beside it. A Settings button opens the panel that says which version this is.
//
// Week 2 adds the Summarize button, the summary card and the key and model settings. Every Week 2
// change in this file sits between a "Week 2" and an "end Week 2" marker, so you can see exactly
// what the week added. Week 3 adds the AI usage button and panel, between Week 3 markers. Nothing
// about the Summarize call changes here: the page still sends one request and never retries.
// Week 4 adds the Review intake button and card, and the nurse's decision about the label, between
// Week 4 markers. The page still sends one request with one id, and never a prompt.
// Week 5 adds the Ask about this patient card under the other two, between Week 5 markers. The
// card keeps its own state; the conversation itself lives in the server's database.
// Week 6 adds the Check against clinic rules button and its card, between Week 6 markers. The page
// sends one id; the server searches its index of the clinic documents and asks the model.
// Week 6 also changes the layout: by Week 5 the assistant's cards stacked above the form took most
// of the window. Now one tabbed panel (Tabs.tsx) holds everything, the intake form as its first tab
// with the row of visits above it, and each tab that calls the model carries its own button at the top.
// The scan moved into a tab too, so Show scan and Hide scan are gone, and a small Upload scan button
// in the header attaches a scan to a visit that has none.
// Week 7 adds Read the scan to the New patient screen, between Week 7 markers: the model fills in the
// form as a draft and the nurse saves it. After a save, the Safety check now starts by itself.
// Week 8 adds the Scores button and panel, between Week 8 markers. It is for the class, not for the
// nurse: it shows how good the answers were when they were last measured, and calls no model.
// Week 9: when the injection check stops a form, the summary, review and Safety check cards drop the
// answer they kept from before, so the stop is the only thing they show (Week 9 markers).
import { useEffect, useRef, useState } from 'react'
import { Footer } from './components/Footer'
import { IntakeForm } from './components/IntakeForm'
import { PatientHeader } from './components/PatientHeader'
import { PatientList } from './components/PatientList'
import { ScanPane } from './components/ScanPane'
import { TopBar } from './components/TopBar'
import { VisitTabs } from './components/VisitTabs'
import { NewPatientForm, type NewPatientFormHandle } from './features/newPatient/NewPatientForm'
import { SettingsPanel } from './features/settings/SettingsPanel'
// ── Week 2 ─────────────────────────────────────────────────────────────────────────────────────
import { loadSettings, type SettingsInfo } from './features/settings/settings'
import { SummaryCard } from './features/summarize/SummaryCard'
import { requestSummary, type Summary } from './features/summarize/summarize'
// ── end Week 2 ─────────────────────────────────────────────────────────────────────────────────
// ── Week 3 ─────────────────────────────────────────────────────────────────────────────────────
import { UsagePanel } from './features/usage/UsagePanel'
// ── end Week 3 ─────────────────────────────────────────────────────────────────────────────────
// ── Week 4 ─────────────────────────────────────────────────────────────────────────────────────
import { ReviewCard, type LabelDecision } from './features/review/ReviewCard'
import { requestReview, type ReviewResult } from './features/review/review'
// ── end Week 4 ─────────────────────────────────────────────────────────────────────────────────
// ── Week 5 ─────────────────────────────────────────────────────────────────────────────────────
import { ChatCard } from './features/chat/ChatCard'
// ── end Week 5 ─────────────────────────────────────────────────────────────────────────────────
// ── Week 6 ─────────────────────────────────────────────────────────────────────────────────────
import { RulesCard } from './features/rules/RulesCard'
import { ClinicRulesList, type RuleFocus } from './features/rules/ClinicRulesList'
import { requestRulesCheck, type RulesResult } from './features/rules/rules'
import { Tabs, type Tab } from './components/Tabs'
import { uploadScan } from './features/scan/scan'
// ── end Week 6 ─────────────────────────────────────────────────────────────────────────────────
// ── Week 8 ──────────────────────────────────────────────────────────────────────────────────────
import { ScoresPanel } from './features/scores/ScoresPanel'
import { missAnchor } from './features/scores/missTarget'
// ── end Week 8 ──────────────────────────────────────────────────────────────────────────────────
// ── Week 9 ──────────────────────────────────────────────────────────────────────────────────────
import { isInjectionStop } from './features/injection/injectionStop'
// ── end Week 9 ──────────────────────────────────────────────────────────────────────────────────
import { CLINIC_DAY_LABEL, CLINIC_SESSION } from './lib/clinic'
import { loadPatients } from './lib/data'
import { shortDate } from './lib/format'
import type { IntakeFormRow, Patient } from './lib/types'

// ── Week 9 ──────────────────────────────────────────────────────────────────────────────────────
/** A copy of a per-visit record without that visit's entry. */
function withoutVisit<T>(all: Record<number, T>, id: number): Record<number, T> {
  const rest = { ...all }
  delete rest[id]
  return rest
}
// ── end Week 9 ──────────────────────────────────────────────────────────────────────────────────

/** Week 6: the tabs of the panel under the form. */
type TabId = 'form' | 'review' | 'rules' | 'clinicRules' | 'summary' | 'chat' | 'scan'

export default function App() {
  const [patients, setPatients] = useState<Patient[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // Which of the selected patient's visits is on screen: 0 is the newest.
  const [visitIndex, setVisitIndex] = useState(0)
  // ── Week 6: which tab of the panel under the form is open. Pressing a button opens its tab.
  const [tab, setTab] = useState<TabId>('form')
  // Week 6: the rule a Safety check alert asked to show in the Clinic rules tab.
  const [ruleFocus, setRuleFocus] = useState<RuleFocus | null>(null)
  // Week 6: the similarity and "found by" on each alert, for class. Off by default, so the nurse sees a clean alert.
  const [showRetrieval, setShowRetrieval] = useState(false)
  const openRule = (document: string, section: string) => {
    setRuleFocus({ document, section, at: Date.now() })
    setTab('clinicRules')
  }
  // Upload scan on a patient's page: the hidden file input and the id of the visit being uploaded to.
  const scanInput = useRef<HTMLInputElement>(null)
  const [scanBusyId, setScanBusyId] = useState<number | null>(null)
  // ── end Week 6
  // A problem loading or saving, shown at the top of the page.
  const [error, setError] = useState('')
  // A note after a save, such as a scan that could not be kept.
  const [notice, setNotice] = useState('')
  // Whether the Settings panel is open.
  const [settingsOpen, setSettingsOpen] = useState(false)
  // ── Week 3 ───────────────────────────────────────────────────────────────────────────────────
  // Whether the AI usage panel is open.
  const [usageOpen, setUsageOpen] = useState(false)
  // ── end Week 3 ───────────────────────────────────────────────────────────────────────────────
  // ── Week 8 ────────────────────────────────────────────────────────────────────────────────────
  // Whether the Scores panel is open.
  const [scoresOpen, setScoresOpen] = useState(false)
  // ── Week 8 (December 14): a miss in the Scores panel opens that patient's form at the box that was
  // wrong. The row's id is set here and lit once the form is on the page.
  const [litField, setLitField] = useState<string | null>(null)
  function openMiss(name: string, field: string) {
    const patient = patients.find((p) => p.fullName === name)
    if (!patient) { setNotice(`${name} is not on today's list.`); return }
    setScoresOpen(false)
    select(patient.id)
    setTab('form')
    setLitField(missAnchor(field) ?? 'field-name')
  }
  useEffect(() => {
    if (!litField) return
    const row = document.getElementById(litField)
    if (!row) return
    row.scrollIntoView({ block: 'center', behavior: 'smooth' })
    row.classList.add('lit')
    const timer = setTimeout(() => { row.classList.remove('lit'); setLitField(null) }, 3000)
    return () => clearTimeout(timer)
  }, [litField, selectedId, tab])
  // ── end Week 8 (December 14)
  // ── end Week 8 ───────────────────────────────────────────────────────────────────────────────

  // The New patient form: whether it is open, and the scan the nurse picked for it. The browser
  // gives a picked file a temporary address (an object URL) so the page can show it before it is saved.
  const [adding, setAdding] = useState(false)
  const [pickedScan, setPickedScan] = useState<{ file: File; url: string } | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  // ── Week 7 ───────────────────────────────────────────────────────────────────────────────────
  // The form holds the draft, so the form does the reading; this page only passes on the click.
  const newForm = useRef<NewPatientFormHandle>(null)
  const [readingScan, setReadingScan] = useState(false)
  // The visits whose Safety check was started by saving the form, not by the button.
  const [startedOnSave, setStartedOnSave] = useState<Record<number, boolean>>({})
  // ── end Week 7 ───────────────────────────────────────────────────────────────────────────────

  // ── Week 2 ───────────────────────────────────────────────────────────────────────────────────
  // One summary (or one error) per visit, by the form's id, kept only while the page is open.
  // Nothing the model writes is saved to the database: reload the page and the summaries are gone.
  const [summaries, setSummaries] = useState<Record<number, Summary>>({})
  const [summaryErrors, setSummaryErrors] = useState<Record<number, string>>({})
  // The id of the visit being summarized right now, or null. Only one request runs at a time.
  const [busyId, setBusyId] = useState<number | null>(null)
  // What the server says about the model and the key.
  const [settings, setSettings] = useState<SettingsInfo | null>(null)

  // Ask the server once whether a key is saved, so the page can say so next to the button.
  useEffect(() => {
    loadSettings().then(setSettings).catch(() => setSettings(null))
  }, [])

  /** Runs when the nurse clicks Summarize. Asks the server and keeps the answer for this visit. */
  async function summarize(visit: IntakeFormRow) {
    setBusyId(visit.id)
    setSummaryErrors((all) => ({ ...all, [visit.id]: '' })) // clear the last error, if any
    try {
      const summary = await requestSummary(visit)
      setSummaries((all) => ({ ...all, [visit.id]: summary }))
    } catch (e) {
      // requestSummary always throws a short message that is safe to show to the nurse.
      setSummaryErrors((all) => ({ ...all, [visit.id]: (e as Error).message }))
      // ── Week 9: a summary made before the check is not shown under its stop.
      if (isInjectionStop((e as Error).message)) setSummaries((all) => withoutVisit(all, visit.id))
    }
    setBusyId(null)
  }
  // ── end Week 2 ───────────────────────────────────────────────────────────────────────────────

  // ── Week 4 ───────────────────────────────────────────────────────────────────────────────────
  // One review (or one error) per visit, like the summaries: kept while the page is open, never
  // saved. The nurse's decision about the label is kept the same way. Nothing the model says
  // reorders the patient list.
  const [reviews, setReviews] = useState<Record<number, ReviewResult>>({})
  const [reviewErrors, setReviewErrors] = useState<Record<number, string>>({})
  const [labelDecisions, setLabelDecisions] = useState<Record<number, LabelDecision>>({})
  const [reviewBusyId, setReviewBusyId] = useState<number | null>(null)

  /** Runs when the nurse clicks Review intake. One request; the server chooses the prompt version. */
  async function reviewIntake(visit: IntakeFormRow) {
    setReviewBusyId(visit.id)
    setReviewErrors((all) => ({ ...all, [visit.id]: '' }))
    setLabelDecisions((all) => ({ ...all, [visit.id]: 'open' })) // a new answer is a new suggestion
    try {
      const result = await requestReview(visit)
      setReviews((all) => ({ ...all, [visit.id]: result }))
    } catch (e) {
      setReviewErrors((all) => ({ ...all, [visit.id]: (e as Error).message }))
      // ── Week 9: a review made before the check is not shown under its stop.
      if (isInjectionStop((e as Error).message)) setReviews((all) => withoutVisit(all, visit.id))
    }
    setReviewBusyId(null)
  }
  // ── end Week 4 ───────────────────────────────────────────────────────────────────────────────

  // ── Week 6 ───────────────────────────────────────────────────────────────────────────────────
  // One rules check (or one error) per visit, kept while the page is open and never saved, like
  // the summaries and the reviews.
  const [rulesResults, setRulesResults] = useState<Record<number, RulesResult>>({})
  const [rulesErrors, setRulesErrors] = useState<Record<number, string>>({})
  const [rulesBusyId, setRulesBusyId] = useState<number | null>(null)

  /** Runs when the nurse clicks Check against clinic rules. One request with one id. */
  async function checkRules(visit: IntakeFormRow) {
    setRulesBusyId(visit.id)
    setRulesErrors((all) => ({ ...all, [visit.id]: '' }))
    try {
      const result = await requestRulesCheck(visit)
      setRulesResults((all) => ({ ...all, [visit.id]: result }))
    } catch (e) {
      setRulesErrors((all) => ({ ...all, [visit.id]: (e as Error).message }))
      // ── Week 9: a Safety check made before the check is not shown under its stop.
      if (isInjectionStop((e as Error).message)) setRulesResults((all) => withoutVisit(all, visit.id))
    }
    // Week 7: a check started by a save can overlap another visit's, so each clears only its own mark.
    setRulesBusyId((busy) => (busy === visit.id ? null : busy))
  }

  /** Runs when the nurse picks a file under Upload scan: sends it, then shows the Scanned form tab. */
  async function attachScan(visit: IntakeFormRow, file: File | null) {
    if (!file) return
    setScanBusyId(visit.id)
    setError('')
    try {
      const scan_file = await uploadScan(visit.id, file)
      // The visit now has a scan: write it on the copy of the patient the page holds.
      setPatients((list) => list.map((p) => {
        if (!p.visits.some((v) => v.id === visit.id)) return p
        const visits = p.visits.map((v) => (v.id === visit.id ? { ...v, scan_file } : v))
        return { ...p, visits, intake: visits[0] }
      }))
      setTab('scan')
    } catch (e) {
      setError((e as Error).message)
    }
    setScanBusyId(null)
    if (scanInput.current) scanInput.current.value = ''
  }
  // ── end Week 6 ───────────────────────────────────────────────────────────────────────────────

  // Load the patients once, when the page opens, and select the first one by default.
  useEffect(() => {
    loadPatients()
      .then((list) => {
        setPatients(list)
        setSelectedId((current) => current ?? list[0]?.id ?? null)
      })
      .catch((e: Error) => setError(e.message))
  }, [])

  function select(id: string) {
    setSelectedId(id)
    setVisitIndex(0)
    setAdding(false)
    setNotice('')
  }

  function startNew() {
    setAdding(true)
    setNotice('')
    setError('')
  }

  function pickScan(file: File | null) {
    if (pickedScan) URL.revokeObjectURL(pickedScan.url)
    setPickedScan(file ? { file, url: URL.createObjectURL(file) } : null)
  }

  function closeNew() {
    setAdding(false)
    pickScan(null)
  }

  /** After Save: the new patient joins the list at their arrival time and is selected. */
  function saved(patient: Patient, warning?: string) {
    setPatients((list) => [...list, patient].sort((a, b) => a.intake.arrived_at.localeCompare(b.intake.arrived_at)))
    closeNew()
    setSelectedId(patient.id)
    setVisitIndex(0)
    if (patient.intake.scan_file) setTab('scan') // Week 6: the scan is in its tab now
    setNotice(warning ?? `${patient.fullName} was added as record ${patient.record_no}.`)
    // ── Week 7: two features joined into one flow. The nurse has just confirmed the form, so the
    // Safety check reads a form a person has checked, and nobody has to remember to press its button.
    if (!noKey) {
      setTab('rules')
      setStartedOnSave((all) => ({ ...all, [patient.intake.id]: true }))
      void checkRules(patient.intake)
    }
    // ── end Week 7
  }

  const selected = patients.find((p) => p.id === selectedId) ?? null
  const visit = selected?.visits[visitIndex] ?? selected?.intake ?? null
  // The New patient screen grows wider while a scan is open beside its form, so both have room.
  const showingScan = adding && pickedScan !== null
  // ── Week 2 ───────────────────────────────────────────────────────────────────────────────────
  // True once the server has said that no key is saved. While settings are still loading it is
  // false, so the button does not flicker off and on.
  const noKey = settings !== null && !settings.geminiKey.saved
  // ── end Week 2 ───────────────────────────────────────────────────────────────────────────────

  // ── Week 6: the tabs, each saying what it holds for this visit. The review says its label when
  // the nurse has not set it aside; the rules say how many alerts; the scan says when there is one.
  const anyBusy = busyId !== null || reviewBusyId !== null || rulesBusyId !== null
  const review = visit ? reviews[visit.id] : undefined
  const reviewLabel = review?.kind === 'structured' && review.label && (labelDecisions[visit!.id] ?? 'open') !== 'aside' ? review.label.urgency : undefined
  const rules = visit ? rulesResults[visit.id] : undefined
  const tabs: Tab<TabId>[] = visit ? [
    { id: 'form', label: 'Intake form' },
    { id: 'review', label: 'Intake review', detail: reviewLabel && `· ${reviewLabel}`, busy: reviewBusyId === visit.id },
    { id: 'rules', label: 'Safety check', detail: rules?.outcome === 'checked' ? `(${rules.alerts.length})` : undefined, busy: rulesBusyId === visit.id },
    { id: 'clinicRules', label: 'Clinic rules' },
    { id: 'summary', label: 'Assistant summary', busy: busyId === visit.id },
    { id: 'chat', label: 'Ask about this patient' },
    { id: 'scan', label: 'Scanned form', detail: visit.scan_file ? '●' : undefined, busy: scanBusyId === visit.id },
  ] : []
  // ── end Week 6 ───────────────────────────────────────────────────────────────────────────────

  return (
    <div className="app">
      <TopBar
        actions={
          <>
            {/* ── Week 2: the key status next to the Settings button. */}
            {settings && !settings.geminiKey.saved && <span className="pill warn">No Gemini key saved</span>}
            {settings && settings.geminiKey.saved && <span className="pill ok">Key saved · {settings.geminiKey.hint}</span>}
            {/* ── end Week 2 */}
            {/* ── Week 3: today's model calls, as numbers. */}
            <button className="secondary" onClick={() => setUsageOpen(true)}>AI usage</button>
            {/* ── end Week 3 */}
            {/* ── Week 8: how good the answers are, as numbers. */}
            <button className="secondary" onClick={() => setScoresOpen(true)}>Scores</button>
            {/* ── end Week 8 */}
            <button className="secondary" onClick={() => setSettingsOpen(true)}>Settings</button>
          </>
        }
      />
      <main className={showingScan ? 'main wide' : 'main'}>
        <div className="page-head">
          <div>
            <h1>Front desk</h1>
            <p>{CLINIC_DAY_LABEL} · {CLINIC_SESSION}{patients.length > 0 && ` · ${patients.length} patients`}</p>
          </div>
        </div>
        {error && <p className="notice error">{error}</p>}
        {notice && <p className="notice">{notice}</p>}
        <div className="columns">
          <PatientList patients={patients} selectedId={selectedId} onSelect={select} onNew={startNew} adding={adding} />

          {adding && (
            <section className="detail" aria-label="New patient">
              <div className="card patient-head">
                <span className="avatar large">+</span>
                <div className="grow">
                  <h2>New patient</h2>
                  <p className="muted">Walk-in · the record number is given when you save</p>
                </div>
                <span className="head-actions">
                  {/* The file input is hidden; this button opens it. */}
                  <input
                    ref={fileInput}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    hidden
                    onChange={(e) => pickScan(e.target.files?.[0] ?? null)}
                  />
                  {/* ── Week 7: the button. Off without a scan to read or a key to call with. */}
                  <button
                    type="button"
                    className="primary"
                    disabled={noKey || !pickedScan || readingScan}
                    title={noKey ? 'Add a Gemini key in Settings first' : !pickedScan ? 'Upload a scan first' : undefined}
                    onClick={() => newForm.current?.readScan()}
                  >
                    {readingScan ? 'Reading...' : 'Read the scan'}
                  </button>
                  {/* ── end Week 7 */}
                  <button type="button" className="secondary" disabled={readingScan} onClick={() => fileInput.current?.click()}>
                    {pickedScan ? 'Replace scan' : 'Upload scan'}
                  </button>
                  <a className="secondary as-link" href="/paper/intake-form-blank.png" target="_blank" rel="noreferrer">Blank paper form</a>
                </span>
              </div>
              <div className={pickedScan ? 'detail-body with-scan' : 'detail-body'}>
                {pickedScan && <ScanPane src={pickedScan.url} type={pickedScan.file.type} title={pickedScan.file.name} onClose={readingScan ? undefined : () => pickScan(null)} />}
                <NewPatientForm ref={newForm} scan={pickedScan?.file ?? null} onSaved={saved} onCancel={closeNew} onReading={setReadingScan} />
              </div>
            </section>
          )}

          {!adding && selected && visit && (
            <section className="detail" aria-label="Selected patient">
              {/* ── Week 6: the header keeps one small button, Upload scan. The assistant's buttons moved under the form. */}
              <PatientHeader
                patient={selected}
                actions={
                  <span className="head-actions">
                    <input
                      ref={scanInput}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      hidden
                      onChange={(e) => attachScan(visit, e.target.files?.[0] ?? null)}
                    />
                    <button type="button" className="secondary small" disabled={scanBusyId !== null} onClick={() => scanInput.current?.click()}>
                      {scanBusyId === visit.id ? 'Uploading...' : visit.scan_file ? 'Replace scan' : 'Upload scan'}
                    </button>
                  </span>
                }
              />
              {/* ── end Week 6 */}
              {/* ── Week 2: the note when there is no key. */}
              {noKey && (
                <p className="notice">
                  {/* Week 4: two buttons now, so the sentence names the assistant and not one button. */}
                  The assistant's buttons are off until a Gemini key is saved.{' '}
                  <button className="link" onClick={() => setSettingsOpen(true)}>Open Settings</button> to add one.
                </p>
              )}
              {/* ── end Week 2 */}
              {/* ── Week 6: the tabbed panel. Each tab that calls the model carries its own button at the
                  top, shown before there is a result, so the tab says what it is for. Without a key there
                  is nothing to call, so the buttons are off and the note above says why. Nothing on screen
                  should look like it works when it cannot. Each card is kept per visit, so a visit tab shows
                  that visit's answers. The chat tab's button is the Ask button of its question box. */}
              <Tabs tabs={tabs} selected={tab} onSelect={setTab}>
                {tab === 'form' && (
                  <>
                    {/* The row of visits sits above the form, since it chooses which form is shown. Every
                        other tab follows the visit chosen here. */}
                    <VisitTabs label="Visits" visits={selected.visits} selected={visitIndex} onSelect={setVisitIndex} />
                    <IntakeForm patient={selected} visit={visit} inTab />
                  </>
                )}
                {tab === 'review' && (
                  <div className="tab-actions">
                    {/* Week 4's button. */}
                    <button type="button" className="primary" disabled={noKey || anyBusy} title={noKey ? 'Add a Gemini key in Settings first' : undefined} onClick={() => reviewIntake(visit)}>
                      {reviews[visit.id] ? 'Review again' : 'Review intake'}
                    </button>
                    {!reviews[visit.id] && !reviewErrors[visit.id] && reviewBusyId !== visit.id && (
                      <span className="muted">The assistant reads this form for what the nurse should see first.</span>
                    )}
                  </div>
                )}
                {tab === 'review' && (
                  reviews[visit.id] || reviewErrors[visit.id] || reviewBusyId === visit.id ? (
                    <ReviewCard
                      inTab
                      result={reviews[visit.id]}
                      error={reviewErrors[visit.id]}
                      busy={reviewBusyId === visit.id}
                      decision={labelDecisions[visit.id] ?? 'open'}
                      onDecide={(d) => setLabelDecisions((all) => ({ ...all, [visit.id]: d }))}
                    />
                  ) : null
                )}
                {tab === 'rules' && (
                  <div className="tab-actions">
                    {/* Week 6's button. */}
                    <button type="button" className="primary" disabled={noKey || anyBusy} title={noKey ? 'Add a Gemini key in Settings first' : undefined} onClick={() => { setStartedOnSave((all) => ({ ...all, [visit.id]: false })); void checkRules(visit) }}>
                      {rulesResults[visit.id] ? 'Check again' : 'Run safety check'}
                    </button>
                    {/* The tab says Safety check; this line says what the check rests on, before and after a run. */}
                    <span className="muted">
                      {/* Week 7: after a save, nobody pressed the button, so the line says what started it. */}
                      {startedOnSave[visit.id] && <strong>Started when the form was saved. </strong>}
                      Checks this form against the clinic's own rules: the front desk intake policy and the medication and allergy reference.
                    </span>
                    <label className="retrieval-switch" title="Shows how each rule was found: its similarity to the form (0 to 1) and the lines of the form that found it">
                      <input type="checkbox" checked={showRetrieval} onChange={(e) => setShowRetrieval(e.target.checked)} />
                      Show retrieval details
                    </label>
                  </div>
                )}
                {tab === 'rules' && (
                  rulesResults[visit.id] || rulesErrors[visit.id] || rulesBusyId === visit.id ? (
                    <RulesCard inTab result={rulesResults[visit.id]} error={rulesErrors[visit.id]} busy={rulesBusyId === visit.id} onOpenRule={openRule} showRetrieval={showRetrieval} />
                  ) : null
                )}
                {/* The rules the Safety check uses, to read. The same for every patient. */}
                {tab === 'clinicRules' && <ClinicRulesList focus={ruleFocus} />}
                {tab === 'summary' && (
                  <div className="tab-actions">
                    {/* Week 2's button. */}
                    <button type="button" className="primary" disabled={noKey || anyBusy} title={noKey ? 'Add a Gemini key in Settings first' : undefined} onClick={() => summarize(visit)}>
                      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l1.8 5.2L19 9l-5.2 1.8L12 16l-1.8-5.2L5 9l5.2-1.8L12 2zm7 11l.9 2.6 2.6.9-2.6.9L19 20l-.9-2.6-2.6-.9 2.6-.9L19 13zM5 14l.7 2 2 .7-2 .7L5 19l-.7-1.9-2-.7 2-.7L5 14z"/></svg>
                      {summaries[visit.id] ? 'Summarize again' : 'Summarize intake'}
                    </button>
                    {!summaries[visit.id] && !summaryErrors[visit.id] && busyId !== visit.id && (
                      <span className="muted">Four lines about this visit.</span>
                    )}
                  </div>
                )}
                {tab === 'summary' && (
                  summaries[visit.id] || summaryErrors[visit.id] || busyId === visit.id ? (
                    <SummaryCard inTab summary={summaries[visit.id]} error={summaryErrors[visit.id]} busy={busyId === visit.id} />
                  ) : null
                )}
                {tab === 'chat' && <ChatCard key={visit.id} inTab formId={visit.id} noKey={noKey} />}
                {tab === 'scan' && (
                  visit.scan_file ? (
                    <ScanPane
                      inTab
                      src={`/api/scans/${visit.id}`}
                      type={visit.scan_file.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg'}
                      title={`Scanned form · ${shortDate(visit.visit_date)}`}
                    />
                  ) : (
                    <p className="muted">
                      This visit has no scan.{' '}
                      <button type="button" className="link" onClick={() => scanInput.current?.click()}>Upload scan</button> to attach one.
                    </p>
                  )
                )}
              </Tabs>
              {/* ── end Week 6 */}
            </section>
          )}
        </div>
      </main>
      <Footer />
      {/* The Settings panel, shown over the page when open. Week 2 passes it `info` and `onChange`. */}
      {settingsOpen && <SettingsPanel onClose={() => setSettingsOpen(false)} info={settings} onChange={setSettings} />}
      {/* ── Week 3: the AI usage panel, shown over the page when open. It loads today's records when it opens. */}
      {usageOpen && <UsagePanel onClose={() => setUsageOpen(false)} />}
      {/* ── end Week 3 */}
      {/* ── Week 8: the Scores panel, shown over the page when open. It loads the saved results and calls no model. */}
      {scoresOpen && <ScoresPanel onClose={() => setScoresOpen(false)} onOpenMiss={openMiss} noKey={noKey} />}
      {/* ── end Week 8 */}
    </div>
  )
}
