// NEW IN WEEK 6. This file did not exist before.
//
// The Clinic rules tab: every rule the Safety check can use, so a nurse or a student can read them.
// These are the same passages the check searches: one per section of the clinic's two documents.
// Plain reading, no model and no search: each section's name opens its text.
import { useEffect, useState } from 'react'

type ClinicRule = { document: string; section: string; text: string }

/** An open book, as on the Clinic rule part of each Safety check alert. */
function BookIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 4h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2z" />
      <path d="M22 4h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7z" />
    </svg>
  )
}

export function ClinicRulesList() {
  const [rules, setRules] = useState<ClinicRule[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    fetch('/api/clinic-rules')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((body: { rules: ClinicRule[] }) => live && setRules(body.rules))
      .catch(() => live && setError('The clinic rules could not be loaded. Try again in a moment.'))
    return () => { live = false }
  }, [])

  if (error) return <p className="notice error">{error}</p>
  if (!rules) return <p className="muted waiting"><span className="spinner" aria-hidden="true" />Loading the clinic rules.</p>

  // The documents in the order the server gives them, each with its sections.
  const documents = [...new Set(rules.map((r) => r.document))]
  return (
    <div className="clinic-rules">
      <p className="muted">
        The {rules.length} rules the Safety check searches, from the clinic&rsquo;s {documents.length} documents. Click a rule to read it.
      </p>
      {documents.map((document) => {
        const sections = rules.filter((r) => r.document === document)
        return (
          <section key={document} className="clinic-doc">
            <h3 className="clinic-doc-title"><BookIcon />{document}<span className="clinic-doc-count">{sections.length} rules</span></h3>
            <ul>
              {sections.map((rule) => (
                <li key={rule.section}>
                  <details>
                    <summary>{rule.section}</summary>
                    <p>{rule.text}</p>
                  </details>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
