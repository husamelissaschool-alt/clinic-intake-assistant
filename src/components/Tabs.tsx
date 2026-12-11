// NEW IN WEEK 6. This file did not exist before.
//
// One row of tabs and the panel under it. The page used to stack every assistant card above the
// form, and by Week 5 the cards took most of the window; from Week 6 the form is the one fixed
// panel and the cards share this one. A tab can carry a count or a word after its name, such as
// "Clinic rules (2)" or "Intake review · urgent", so the nurse sees what is in a tab without
// opening it. Arrow keys move between tabs, as they do in a browser.
import type { KeyboardEvent, ReactNode } from 'react'

export type Tab<Id extends string> = {
  id: Id
  label: string
  /** A short addition after the name: a count, a word, both in the tab's muted color. */
  detail?: string
  /** True while the feature behind the tab is working: the tab shows a small turning circle. */
  busy?: boolean
}

type Props<Id extends string> = {
  tabs: Tab<Id>[]
  selected: Id
  onSelect: (id: Id) => void
  /** What the selected tab shows. */
  children: ReactNode
}

export function Tabs<Id extends string>({ tabs, selected, onSelect, children }: Props<Id>) {
  function byKey(e: KeyboardEvent<HTMLDivElement>) {
    const at = tabs.findIndex((t) => t.id === selected)
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key as 'ArrowRight' | 'ArrowLeft']
    if (!step) return
    e.preventDefault()
    const next = tabs[(at + step + tabs.length) % tabs.length]
    onSelect(next.id)
    document.getElementById(`tab-${next.id}`)?.focus()
  }
  return (
    <div className="card tabs-card">
      <div className="tabs" role="tablist" onKeyDown={byKey}>
        {tabs.map((t) => (
          <button
            key={t.id}
            id={`tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={t.id === selected}
            aria-controls={`panel-${t.id}`}
            tabIndex={t.id === selected ? 0 : -1}
            className={t.id === selected ? 'tab selected' : 'tab'}
            onClick={() => onSelect(t.id)}
          >
            {t.label}
            {t.detail && <span className="tab-detail">{t.detail}</span>}
            {t.busy && <span className="spinner small" aria-label="working" />}
          </button>
        ))}
      </div>
      <div className="tab-panel" role="tabpanel" id={`panel-${selected}`} aria-labelledby={`tab-${selected}`}>
        {children}
      </div>
    </div>
  )
}
