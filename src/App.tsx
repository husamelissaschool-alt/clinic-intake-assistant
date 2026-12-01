// The page. It decides what is on screen: today's patients on the left and the selected
// patient's intake form on the right.
//
// Week 2 adds the Summarize button, the summary card and the Settings panel. Every Week 2 change
// in this file sits between a "Week 2" and an "end Week 2" marker, so you can see exactly what
// the week added.
import { useEffect, useState } from 'react'
import { IntakeForm } from './components/IntakeForm'
import { PatientHeader } from './components/PatientHeader'
import { PatientList } from './components/PatientList'
import { Sidebar } from './components/Sidebar'
// ── Week 2 ─────────────────────────────────────────────────────────────────────────────────────
import { SettingsPanel } from './features/settings/SettingsPanel'
import { loadSettings, type SettingsInfo } from './features/settings/settings'
import { SummaryCard } from './features/summarize/SummaryCard'
import { requestSummary, type Summary } from './features/summarize/summarize'
// ── end Week 2 ─────────────────────────────────────────────────────────────────────────────────
import { loadPatients } from './lib/data'
import type { Patient } from './lib/types'

export default function App() {
  const [patients, setPatients] = useState<Patient[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // A problem loading the patients, shown at the top of the page.
  const [error, setError] = useState('')

  // ── Week 2 ───────────────────────────────────────────────────────────────────────────────────
  // One summary (or one error) per patient id, kept only while the page is open. Nothing the
  // model writes is saved to the database: reload the page and the summaries are gone.
  const [summaries, setSummaries] = useState<Record<string, Summary>>({})
  const [summaryErrors, setSummaryErrors] = useState<Record<string, string>>({})
  // The id of the patient being summarized right now, or null. Only one request runs at a time.
  const [busyId, setBusyId] = useState<string | null>(null)
  // What the server says about the model and the key, and whether the Settings panel is open.
  const [settings, setSettings] = useState<SettingsInfo | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)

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
      <Sidebar />
      <main className="main">
        <header className="topbar">
          <div>
            <h1>Front desk</h1>
            <p>Tuesday, January 19 · Morning clinic</p>
          </div>
          {/* ── Week 2: the Settings button, and a reminder when no key is saved yet. */}
          <div className="topbar-actions">
            {settings && !settings.geminiKey.saved && <span className="pill warn">No Gemini key saved</span>}
            <button className="secondary" onClick={() => setSettingsOpen(true)}>Settings</button>
          </div>
          {/* ── end Week 2 */}
        </header>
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
                  <button
                    className="primary"
                    disabled={noKey || busyId !== null}
                    title={noKey ? 'Add a Gemini key in Settings first' : undefined}
                    onClick={() => summarize(selected)}
                  >
                    {summaries[selected.id] ? 'Summarize again' : 'Summarize intake'}
                  </button>
                }
              />
              {noKey && (
                <p className="notice">
                  Summarize is off until a Gemini key is saved.{' '}
                  <button className="link dark" onClick={() => setSettingsOpen(true)}>Open Settings</button> to add one.
                </p>
              )}
              {/* ── Week 2: the card sits between the header and the form. It is empty until the nurse asks. */}
              <SummaryCard summary={summaries[selected.id]} error={summaryErrors[selected.id]} busy={busyId === selected.id} />
              {/* ── end Week 2 */}
              <IntakeForm patient={selected} />
            </section>
          )}
        </div>
      </main>
      {/* ── Week 2: the Settings panel, shown over the page when open. */}
      {settingsOpen && <SettingsPanel info={settings} onChange={setSettings} onClose={() => setSettingsOpen(false)} />}
      {/* ── end Week 2 */}
    </div>
  )
}
