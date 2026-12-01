// The page. It decides what is on screen: today's patients on the left and the selected
// patient's intake form on the right, with a Settings button that opens the panel.
import { useEffect, useState } from 'react'
import { Footer } from './components/Footer'
import { IntakeForm } from './components/IntakeForm'
import { PatientHeader } from './components/PatientHeader'
import { PatientList } from './components/PatientList'
import { TopBar } from './components/TopBar'
import { SettingsPanel } from './features/settings/SettingsPanel'
import { loadPatients } from './lib/data'
import type { Patient } from './lib/types'

export default function App() {
  const [patients, setPatients] = useState<Patient[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // A problem loading the patients, shown at the top of the page.
  const [error, setError] = useState('')
  // Whether the Settings panel is open.
  const [settingsOpen, setSettingsOpen] = useState(false)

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
  return (
    <div className="app">
      <TopBar actions={<button className="secondary" onClick={() => setSettingsOpen(true)}>Settings</button>} />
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
              <PatientHeader patient={selected} />
              <IntakeForm patient={selected} />
            </section>
          )}
        </div>
      </main>
      <Footer />
      {/* The Settings panel, shown over the page when open. */}
      {settingsOpen && <SettingsPanel onClose={() => setSettingsOpen(false)} />}
    </div>
  )
}
