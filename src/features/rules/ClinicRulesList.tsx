// NEW IN WEEK 6. This file did not exist before.
//
// The Clinic rules tab: every rule the Safety check can use, so a nurse or a student can read them.
// These are the same passages the check searches: one per section of the clinic's two documents.
// Each section's name opens its text. The search box keeps the rules whose name or text holds the
// words typed, opens them and marks the words. It is plain text matching in the page, not the
// embeddings: the Safety check's search is the one that finds rules by meaning.
//
// A Safety check alert can open this tab at its rule: that rule opens, scrolls into view and is
// highlighted for a moment.
import { useEffect, useRef, useState, type ReactNode } from 'react'

type ClinicRule = { document: string; section: string; text: string }

/** The rule an alert asked to show. `at` changes on every click, so the same rule can be shown twice. */
export type RuleFocus = { document: string; section: string; at: number }

/** An open book, as on the Clinic rule part of each Safety check alert. */
function BookIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 4h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2z" />
      <path d="M22 4h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7z" />
    </svg>
  )
}

const fold = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')
const keyOf = (r: { document: string; section: string }) => `${fold(r.document)}|${fold(r.section)}`

/** The text with every place the search words appear wrapped in <mark>. */
function marked(text: string, query: string): ReactNode {
  const q = query.trim()
  if (!q) return text
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return text.split(new RegExp(`(${escaped})`, 'gi')).map((part, i) => (i % 2 === 1 ? <mark key={i}>{part}</mark> : part))
}

export function ClinicRulesList({ focus }: { focus?: RuleFocus | null }) {
  const [rules, setRules] = useState<ClinicRule[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<Set<string>>(new Set())
  const [flash, setFlash] = useState<string | null>(null)
  const items = useRef(new Map<string, HTMLLIElement>())

  useEffect(() => {
    let live = true
    fetch('/api/clinic-rules')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((body: { rules: ClinicRule[] }) => live && setRules(body.rules))
      .catch(() => live && setError('The clinic rules could not be loaded. Try again in a moment.'))
    return () => { live = false }
  }, [])

  // An alert's link: clear the search, open that rule, scroll to it, and highlight it for a moment.
  useEffect(() => {
    if (!focus || !rules) return
    const key = keyOf(focus)
    setQuery('')
    setOpen((o) => new Set(o).add(key))
    setFlash(key)
    const scroll = window.setTimeout(() => items.current.get(key)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50)
    const fade = window.setTimeout(() => setFlash(null), 2500)
    return () => { window.clearTimeout(scroll); window.clearTimeout(fade) }
  }, [focus, rules])

  if (error) return <p className="notice error">{error}</p>
  if (!rules) return <p className="muted waiting"><span className="spinner" aria-hidden="true" />Loading the clinic rules.</p>

  const q = fold(query)
  const shown = q ? rules.filter((r) => fold(`${r.section} ${r.text}`).includes(q)) : rules
  const documents = [...new Set(rules.map((r) => r.document))]
  const toggle = (key: string, isOpen: boolean) =>
    setOpen((o) => { const next = new Set(o); if (isOpen) next.add(key); else next.delete(key); return next })

  return (
    <div className="clinic-rules">
      <div className="clinic-search">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search the clinic rules, for example: penicillin, fever, interpreter"
          aria-label="Search the clinic rules"
        />
        <span className="muted">
          {q ? `${shown.length} of ${rules.length} rules match` : `The ${rules.length} rules the Safety check searches, from the clinic’s ${documents.length} documents. Click a rule to read it.`}
        </span>
      </div>
      {q && shown.length === 0 && <p className="muted">No rule mentions &ldquo;{query.trim()}&rdquo;.</p>}
      {documents.map((document) => {
        const sections = shown.filter((r) => r.document === document)
        if (sections.length === 0) return null
        return (
          <section key={document} className="clinic-doc">
            <h3 className="clinic-doc-title"><BookIcon />{document}<span className="clinic-doc-count">{sections.length} {sections.length === 1 ? 'rule' : 'rules'}</span></h3>
            <ul>
              {sections.map((rule) => {
                const key = keyOf(rule)
                return (
                  <li
                    key={key}
                    ref={(el) => { if (el) items.current.set(key, el); else items.current.delete(key) }}
                    className={flash === key ? 'flash' : undefined}
                  >
                    {/* While searching, every match is open so the marked words show. */}
                    <details open={Boolean(q) || open.has(key)} onToggle={(e) => !q && toggle(key, e.currentTarget.open)}>
                      <summary>{marked(rule.section, query)}</summary>
                      <p>{marked(rule.text, query)}</p>
                    </details>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
