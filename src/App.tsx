// The page. It decides what is on screen: the sign-in form, or the front desk with today's
// patients on the left and the selected patient's intake form on the right.
//
// Week 2 adds the Summarize button and the summary card. Every Week 2 change in this file sits
// between a "Week 2" and an "end Week 2" marker, so you can see exactly what the week added.
import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { IntakeForm } from './components/IntakeForm'
import { PatientHeader } from './components/PatientHeader'
import { PatientList } from './components/PatientList'
import { Sidebar } from './components/Sidebar'
import { SignIn } from './components/SignIn'
// ── Week 2 ─────────────────────────────────────────────────────────────────────────────────────
import { SummaryCard } from './features/summarize/SummaryCard'
import { requestSummary, type Summary } from './features/summarize/summarize'
// ── end Week 2 ─────────────────────────────────────────────────────────────────────────────────
import { loadPatients } from './lib/data'
import { supabase } from './lib/supabase'
import type { Patient } from './lib/types'

export default function App() {
  // Who is signed in. Stays null in sample mode, where there is no Supabase project to sign in to.
  const [session, setSession] = useState<Session | null>(null)
  // True once we know whether somebody is signed in. In sample mode there is nothing to wait for.
  const [ready, setReady] = useState(!supabase)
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

  /** Runs when the nurse clicks Summarize. Asks the backend and keeps the answer for this patient. */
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

  // When the app is connected to Supabase, a nurse has to sign in before any patient is shown.
  // This effect reads the current session once, then listens for sign-in and sign-out.
  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setReady(true)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => data.subscription.unsubscribe()
  }, [])

  // In sample mode everybody counts as signed in.
  const signedIn = !supabase || !!session
  // Load today's patients once we are allowed to, and select the first one by default.
  useEffect(() => {
    if (!ready || !signedIn) return
    loadPatients()
      .then((list) => {
        setPatients(list)
        setSelectedId((current) => current ?? list[0]?.id ?? null)
      })
      .catch((e: Error) => setError(e.message))
  }, [ready, signedIn])

  // Still checking the session: show nothing rather than a flash of the sign-in form.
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
              {/* ── Week 2: the button goes in the header's `actions` slot, which the baseline left empty.
                  In sample mode there is no backend to call, so the button is disabled and the note
                  below the header says why. Nothing on screen should look like it works when it cannot. */}
              <PatientHeader
                patient={selected}
                actions={
                  <button
                    className="primary"
                    disabled={!supabase || busyId !== null}
                    title={supabase ? undefined : 'Not available in sample mode'}
                    onClick={() => summarize(selected)}
                  >
                    {summaries[selected.id] ? 'Summarize again' : 'Summarize intake'}
                  </button>
                }
              />
              {!supabase && (
                <p className="notice">
                  Summarize is off in sample mode: there is no Supabase project to send the form to. Week 3 walks
                  through connecting one.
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
    </div>
  )
}
