// The page. It decides what is on screen: today's patients on the left and the selected
// patient's intake form on the right.
import { useEffect, useState } from 'react'
import { IntakeForm } from './components/IntakeForm'
import { PatientHeader } from './components/PatientHeader'
import { PatientList } from './components/PatientList'
import { Sidebar } from './components/Sidebar'
import { loadPatients } from './lib/data'
import type { Patient } from './lib/types'

export default function App() {
  const [patients, setPatients] = useState<Patient[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // A problem loading the patients, shown at the top of the page.
  const [error, setError] = useState('')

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
      <Sidebar />
      <main className="main">
        <header className="topbar">
          <div>
            <h1>Front desk</h1>
            <p>Tuesday, January 19 · Morning clinic</p>
          </div>
        </header>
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
    </div>
  )
}
