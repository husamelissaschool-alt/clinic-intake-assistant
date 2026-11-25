import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { IntakeForm } from './components/IntakeForm'
import { PatientHeader } from './components/PatientHeader'
import { PatientList } from './components/PatientList'
import { Sidebar } from './components/Sidebar'
import { SignIn } from './components/SignIn'
import { SummaryCard } from './features/summarize/SummaryCard'
import { requestSummary, type Summary } from './features/summarize/summarize'
import { loadPatients } from './lib/data'
import { supabase } from './lib/supabase'
import type { Patient } from './lib/types'

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(!supabase)
  const [patients, setPatients] = useState<Patient[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [error, setError] = useState('')
  // Week 2: one summary (or one error) per patient, kept only while the page is open.
  const [summaries, setSummaries] = useState<Record<string, Summary>>({})
  const [summaryErrors, setSummaryErrors] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)

  async function summarize(patient: Patient) {
    setBusyId(patient.id)
    setSummaryErrors((all) => ({ ...all, [patient.id]: '' }))
    try {
      const summary = await requestSummary(patient)
      setSummaries((all) => ({ ...all, [patient.id]: summary }))
    } catch (e) {
      setSummaryErrors((all) => ({ ...all, [patient.id]: (e as Error).message }))
    }
    setBusyId(null)
  }

  // When the app is connected to Supabase, a nurse has to sign in before any patient is shown.
  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setReady(true)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => data.subscription.unsubscribe()
  }, [])

  const signedIn = !supabase || !!session
  useEffect(() => {
    if (!ready || !signedIn) return
    loadPatients()
      .then((list) => {
        setPatients(list)
        setSelectedId((current) => current ?? list[0]?.id ?? null)
      })
      .catch((e: Error) => setError(e.message))
  }, [ready, signedIn])

  if (!ready) return null
  if (!signedIn) return <SignIn />

  const selected = patients.find((p) => p.id === selectedId) ?? null
  return (
    <div className="app">
      <Sidebar email={session?.user.email} onSignOut={supabase ? () => supabase!.auth.signOut() : undefined} />
      <main className="main">
        <header className="topbar">
          <div>
            <h1>Front desk</h1>
            <p>Tuesday, January 19 · Morning clinic</p>
          </div>
          {!supabase && <span className="pill warn">Sample mode · not connected to Supabase</span>}
        </header>
        {error && <p className="notice error">{error}</p>}
        <div className="columns">
          <PatientList patients={patients} selectedId={selectedId} onSelect={setSelectedId} />
          {selected && (
            <section className="detail" aria-label="Selected patient">
              <PatientHeader
                patient={selected}
                actions={
                  <button className="primary" disabled={busyId !== null} onClick={() => summarize(selected)}>
                    {summaries[selected.id] ? 'Summarize again' : 'Summarize intake'}
                  </button>
                }
              />
              <SummaryCard summary={summaries[selected.id]} error={summaryErrors[selected.id]} busy={busyId === selected.id} />
              <IntakeForm patient={selected} />
            </section>
          )}
        </div>
      </main>
    </div>
  )
}
