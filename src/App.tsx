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
// sends one id; the server searches its own index of the clinic documents and asks the model.
import { useEffect, useRef, useState } from 'react'
import { Footer } from './components/Footer'
import { IntakeForm } from './components/IntakeForm'
import { PatientHeader } from './components/PatientHeader'
import { PatientList } from './components/PatientList'
import { ScanPane } from './components/ScanPane'
import { TopBar } from './components/TopBar'
import { VisitTabs } from './components/VisitTabs'
import { NewPatientForm } from './features/newPatient/NewPatientForm'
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
import { requestRulesCheck, type RulesResult } from './features/rules/rules'
// ── end Week 6 ─────────────────────────────────────────────────────────────────────────────────
import { CLINIC_DAY_LABEL, CLINIC_SESSION } from './lib/clinic'
import { loadPatients } from './lib/data'
import { shortDate } from './lib/format'
import type { IntakeFormRow, Patient } from './lib/types'

export default function App() {
  const [patients, setPatients] = useState<Patient[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // Which of the selected patient's visits is on screen: 0 is the newest.
  const [visitIndex, setVisitIndex] = useState(0)
  // Whether the saved scan of that visit is shown beside the form.
  const [scanOpen, setScanOpen] = useState(false)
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

  // The New patient form: whether it is open, and the scan the nurse picked for it. The browser
  // gives a picked file a temporary address (an object URL) so the page can show it before it is saved.
  const [adding, setAdding] = useState(false)
  const [pickedScan, setPickedScan] = useState<{ file: File; url: string } | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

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
    }
    setRulesBusyId(null)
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
    setScanOpen(false)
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
    setScanOpen(Boolean(patient.intake.scan_file))
    setNotice(warning ?? `${patient.fullName} was added as record ${patient.record_no}.`)
  }

  const selected = patients.find((p) => p.id === selectedId) ?? null
  const visit = selected?.visits[visitIndex] ?? selected?.intake ?? null
  // The page grows wider while a scan is open beside a form, so both have room.
  const showingScan = adding ? pickedScan !== null : scanOpen && Boolean(visit?.scan_file)
  // ── Week 2 ───────────────────────────────────────────────────────────────────────────────────
  // True once the server has said that no key is saved. While settings are still loading it is
  // false, so the button does not flicker off and on.
  const noKey = settings !== null && !settings.geminiKey.saved
  // ── end Week 2 ───────────────────────────────────────────────────────────────────────────────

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
                  <button type="button" className="secondary" onClick={() => fileInput.current?.click()}>
                    {pickedScan ? 'Replace scan' : 'Upload scan'}
                  </button>
                  <a className="secondary as-link" href="/paper/intake-form-blank.png" target="_blank" rel="noreferrer">Blank paper form</a>
                </span>
              </div>
              <div className={pickedScan ? 'detail-body with-scan' : 'detail-body'}>
                {pickedScan && <ScanPane src={pickedScan.url} type={pickedScan.file.type} title={pickedScan.file.name} onClose={() => pickScan(null)} />}
                <NewPatientForm scan={pickedScan?.file ?? null} onSaved={saved} onCancel={closeNew} />
              </div>
            </section>
          )}

          {!adding && selected && visit && (
            <section className="detail" aria-label="Selected patient">
              <PatientHeader
                patient={selected}
                actions={
                  <span className="head-actions">
                    {visit.scan_file && (
                      <button type="button" className="secondary" onClick={() => setScanOpen((o) => !o)}>
                        {scanOpen ? 'Hide scan' : 'Show scan'}
                      </button>
                    )}
                    {/* ── Week 2: the Summarize button, beside Show scan. Without a key there is nothing to
                        call, so the button is off and the note under the header says why. Nothing on screen
                        should look like it works when it cannot. */}
                    <button
                      type="button"
                      className="primary"
                      disabled={noKey || busyId !== null || reviewBusyId !== null || rulesBusyId !== null /* Week 6 */}
                      title={noKey ? 'Add a Gemini key in Settings first' : undefined}
                      onClick={() => summarize(visit)}
                    >
                      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l1.8 5.2L19 9l-5.2 1.8L12 16l-1.8-5.2L5 9l5.2-1.8L12 2zm7 11l.9 2.6 2.6.9-2.6.9L19 20l-.9-2.6-2.6-.9 2.6-.9L19 13zM5 14l.7 2 2 .7-2 .7L5 19l-.7-1.9-2-.7 2-.7L5 14z"/></svg>
                      {summaries[visit.id] ? 'Summarize again' : 'Summarize intake'}
                    </button>
                    {/* ── end Week 2 */}
                    {/* ── Week 4: the second AI button. Same rule: off without a key, one request per click. */}
                    <button
                      type="button"
                      className="secondary"
                      disabled={noKey || busyId !== null || reviewBusyId !== null || rulesBusyId !== null /* Week 6 */}
                      title={noKey ? 'Add a Gemini key in Settings first' : undefined}
                      onClick={() => reviewIntake(visit)}
                    >
                      {reviews[visit.id] ? 'Review again' : 'Review intake'}
                    </button>
                    {/* ── end Week 4 */}
                    {/* ── Week 6: the third AI button. Off without a key; the server says if the documents are not indexed. */}
                    <button
                      type="button"
                      className="secondary"
                      disabled={noKey || busyId !== null || reviewBusyId !== null || rulesBusyId !== null}
                      title={noKey ? 'Add a Gemini key in Settings first' : undefined}
                      onClick={() => checkRules(visit)}
                    >
                      {rulesResults[visit.id] ? 'Check again' : 'Check against clinic rules'}
                    </button>
                    {/* ── end Week 6 */}
                  </span>
                }
              />
              <VisitTabs visits={selected.visits} selected={visitIndex} onSelect={(i) => { setVisitIndex(i); setScanOpen(false) }} />
              {/* ── Week 2: the note when there is no key, and the card. The card sits above the form and
                  the scan, and is empty until the nurse asks. It is kept per visit, so each tab has its own. */}
              {noKey && (
                <p className="notice">
                  {/* Week 4: two buttons now, so the sentence names the assistant and not one button. */}
                  The assistant's buttons are off until a Gemini key is saved.{' '}
                  <button className="link" onClick={() => setSettingsOpen(true)}>Open Settings</button> to add one.
                </p>
              )}
              {/* ── Week 4: the review card, above the summary. Both sit above the form, never in place of it. */}
              <ReviewCard
                result={reviews[visit.id]}
                error={reviewErrors[visit.id]}
                busy={reviewBusyId === visit.id}
                decision={labelDecisions[visit.id] ?? 'open'}
                onDecide={(d) => setLabelDecisions((all) => ({ ...all, [visit.id]: d }))}
              />
              {/* ── end Week 4 */}
              {/* ── Week 6: the rules card, under the review and above the summary. */}
              <RulesCard result={rulesResults[visit.id]} error={rulesErrors[visit.id]} busy={rulesBusyId === visit.id} />
              {/* ── end Week 6 */}
              <SummaryCard summary={summaries[visit.id]} error={summaryErrors[visit.id]} busy={busyId === visit.id} />
              {/* ── end Week 2 */}
              {/* ── Week 5: the conversation about this visit, under the two cards and above the form.
                  The key gives each visit its own card, so a visit tab shows that visit's conversation. */}
              <ChatCard key={visit.id} formId={visit.id} noKey={noKey} />
              {/* ── end Week 5 */}
              <div className={showingScan ? 'detail-body with-scan' : 'detail-body'}>
                {showingScan && (
                  <ScanPane
                    src={`/api/scans/${visit.id}`}
                    type={visit.scan_file!.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg'}
                    title={`Scanned form · ${shortDate(visit.visit_date)}`}
                    onClose={() => setScanOpen(false)}
                  />
                )}
                <IntakeForm patient={selected} visit={visit} />
              </div>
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
    </div>
  )
}
