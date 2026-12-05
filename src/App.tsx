// The page. It decides what is on screen: today's patients on the left and, on the right, either
// the selected patient (header, visits, the form, and the scan when asked for) or the New patient
// form with its scan beside it. A Settings button opens the panel that says which version this is.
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
import { CLINIC_DAY_LABEL, CLINIC_SESSION } from './lib/clinic'
import { loadPatients } from './lib/data'
import { shortDate } from './lib/format'
import type { Patient } from './lib/types'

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

  // The New patient form: whether it is open, and the scan the nurse picked for it. The browser
  // gives a picked file a temporary address (an object URL) so the page can show it before it is saved.
  const [adding, setAdding] = useState(false)
  const [pickedScan, setPickedScan] = useState<{ file: File; url: string } | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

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

  return (
    <div className="app">
      <TopBar actions={<button className="secondary" onClick={() => setSettingsOpen(true)}>Settings</button>} />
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
                  visit.scan_file ? (
                    <button type="button" className="secondary" onClick={() => setScanOpen((o) => !o)}>
                      {scanOpen ? 'Hide scan' : 'Show scan'}
                    </button>
                  ) : undefined
                }
              />
              <VisitTabs visits={selected.visits} selected={visitIndex} onSelect={(i) => { setVisitIndex(i); setScanOpen(false) }} />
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
      {/* The Settings panel, shown over the page when open. */}
      {settingsOpen && <SettingsPanel onClose={() => setSettingsOpen(false)} />}
    </div>
  )
}
