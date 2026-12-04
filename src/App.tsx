// The page. It decides what is on screen: today's patients on the left and the selected
// patient's intake form on the right, with a Settings button that opens the panel.
//
// Week 2 adds the Summarize button, the summary card and the key and model settings. Every Week 2
// change in this file sits between a "Week 2" and an "end Week 2" marker, so you can see exactly
// what the week added. Week 3 adds the AI usage button and panel, between Week 3 markers. Nothing
// about the Summarize call changes here: the page still sends one request and never retries.
// Week 4 adds the Structured intake button and card, and the nurse's decision about the flag,
// between Week 4 markers. The page still sends one request with one id, and never a prompt.
import { useEffect, useState } from 'react'
import { Footer } from './components/Footer'
import { IntakeForm } from './components/IntakeForm'
import { PatientHeader } from './components/PatientHeader'
import { PatientList } from './components/PatientList'
import { TopBar } from './components/TopBar'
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
import { IntakeCard, type FlagDecision } from './features/intake/IntakeCard'
import { requestIntake, type IntakeResult } from './features/intake/intake'
// ── end Week 4 ─────────────────────────────────────────────────────────────────────────────────
import { loadPatients } from './lib/data'
import type { Patient } from './lib/types'

export default function App() {
  const [patients, setPatients] = useState<Patient[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // A problem loading the patients, shown at the top of the page.
  const [error, setError] = useState('')
  // Whether the Settings panel is open.
  const [settingsOpen, setSettingsOpen] = useState(false)
  // ── Week 3 ───────────────────────────────────────────────────────────────────────────────────
  // Whether the AI usage panel is open.
  const [usageOpen, setUsageOpen] = useState(false)
  // ── end Week 3 ───────────────────────────────────────────────────────────────────────────────

  // ── Week 2 ───────────────────────────────────────────────────────────────────────────────────
  // One summary (or one error) per patient id, kept only while the page is open. Nothing the
  // model writes is saved to the database: reload the page and the summaries are gone.
  const [summaries, setSummaries] = useState<Record<string, Summary>>({})
  const [summaryErrors, setSummaryErrors] = useState<Record<string, string>>({})
  // The id of the patient being summarized right now, or null. Only one request runs at a time.
  const [busyId, setBusyId] = useState<string | null>(null)
  // What the server says about the model and the key.
  const [settings, setSettings] = useState<SettingsInfo | null>(null)

  // Ask the server once whether a key is saved, so the page can say so next to the button.
  useEffect(() => {
    loadSettings().then(setSettings).catch(() => setSettings(null))
  }, [])

  /** Runs when the nurse clicks Summarize. Asks the server and keeps the answer for this patient. */
  async function summarize(patient: Patient) {
    setBusyId(patient.id)
    setSummaryErrors((all) => ({ ...all, [patient.id]: '' })) // clear the last error, if any
    try {
      const summary = await requestSummary(patient)
      setSummaries((all) => ({ ...all, [patient.id]: summary }))
    } catch (e) {
      // requestSummary always throws a short message that is safe to show to the nurse.
      setSummaryErrors((all) => ({ ...all, [patient.id]: (e as Error).message }))
    }
    setBusyId(null)
  }
  // ── end Week 2 ───────────────────────────────────────────────────────────────────────────────

  // ── Week 4 ───────────────────────────────────────────────────────────────────────────────────
  // One structured answer (or one error) per patient id, like the summaries: kept while the page
  // is open, never saved. The nurse's decision about the flag is kept the same way. Nothing the
  // model says reorders the patient list.
  const [intakes, setIntakes] = useState<Record<string, IntakeResult>>({})
  const [intakeErrors, setIntakeErrors] = useState<Record<string, string>>({})
  const [flagDecisions, setFlagDecisions] = useState<Record<string, FlagDecision>>({})
  const [intakeBusyId, setIntakeBusyId] = useState<string | null>(null)

  /** Runs when the nurse clicks Structured intake. One request; the server chooses the prompt version. */
  async function readIntake(patient: Patient) {
    setIntakeBusyId(patient.id)
    setIntakeErrors((all) => ({ ...all, [patient.id]: '' }))
    setFlagDecisions((all) => ({ ...all, [patient.id]: 'open' })) // a new answer is a new suggestion
    try {
      const result = await requestIntake(patient)
      setIntakes((all) => ({ ...all, [patient.id]: result }))
    } catch (e) {
      setIntakeErrors((all) => ({ ...all, [patient.id]: (e as Error).message }))
    }
    setIntakeBusyId(null)
  }
  // ── end Week 4 ───────────────────────────────────────────────────────────────────────────────

  // Load today's patients once, when the page opens, and select the first one by default.
  useEffect(() => {
    loadPatients()
      .then((list) => {
        setPatients(list)
        setSelectedId((current) => current ?? list[0]?.id ?? null)
      })
      .catch((e: Error) => setError(e.message))
  }, [])

  const selected = patients.find((p) => p.id === selectedId) ?? null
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
      <main className="main">
        <div className="page-head">
          <div>
            <h1>Front desk</h1>
            <p>Tuesday, January 19 · Morning clinic{patients.length > 0 && ` · ${patients.length} patients`}</p>
          </div>
        </div>
        {error && <p className="notice error">{error}</p>}
        <div className="columns">
          <PatientList patients={patients} selectedId={selectedId} onSelect={setSelectedId} />
          {selected && (
            <section className="detail" aria-label="Selected patient">
              {/* ── Week 2: the button goes in the header's `actions` slot, which the baseline left empty.
                  Without a key there is nothing to call, so the button is off and the note under the
                  header says why. Nothing on screen should look like it works when it cannot. */}
              <PatientHeader
                patient={selected}
                actions={
                  <span className="head-actions">
                    <button
                      className="primary"
                      disabled={noKey || busyId !== null || intakeBusyId !== null}
                      title={noKey ? 'Add a Gemini key in Settings first' : undefined}
                      onClick={() => summarize(selected)}
                    >
                      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l1.8 5.2L19 9l-5.2 1.8L12 16l-1.8-5.2L5 9l5.2-1.8L12 2zm7 11l.9 2.6 2.6.9-2.6.9L19 20l-.9-2.6-2.6-.9 2.6-.9L19 13zM5 14l.7 2 2 .7-2 .7L5 19l-.7-1.9-2-.7 2-.7L5 14z"/></svg>
                      {summaries[selected.id] ? 'Summarize again' : 'Summarize intake'}
                    </button>
                    {/* ── Week 4: the second AI button. Same rule: off without a key, one request per click. */}
                    <button
                      className="secondary"
                      disabled={noKey || busyId !== null || intakeBusyId !== null}
                      title={noKey ? 'Add a Gemini key in Settings first' : undefined}
                      onClick={() => readIntake(selected)}
                    >
                      Structured intake
                    </button>
                    {/* ── end Week 4 */}
                  </span>
                }
              />
              {noKey && (
                <p className="notice">
                  {/* Week 4: two buttons now, so the sentence names the assistant and not one button. */}
                  The assistant's buttons are off until a Gemini key is saved.{' '}
                  <button className="link" onClick={() => setSettingsOpen(true)}>Open Settings</button> to add one.
                </p>
              )}
              {/* ── Week 4: the structured card, above the summary. Both sit above the form, never in place of it. */}
              <IntakeCard
                result={intakes[selected.id]}
                error={intakeErrors[selected.id]}
                busy={intakeBusyId === selected.id}
                decision={flagDecisions[selected.id] ?? 'open'}
                onDecide={(d) => setFlagDecisions((all) => ({ ...all, [selected.id]: d }))}
              />
              {/* ── end Week 4 */}
              {/* ── Week 2: the card sits between the header and the form. It is empty until the nurse asks. */}
              <SummaryCard summary={summaries[selected.id]} error={summaryErrors[selected.id]} busy={busyId === selected.id} />
              {/* ── end Week 2 */}
              <IntakeForm patient={selected} />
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
