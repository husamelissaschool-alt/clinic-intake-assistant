// The row of visits under the patient's name: today's first, then the earlier ones. Clicking one
// shows that visit's form. A patient with one visit shows one tab, so the row reads the same way
// for everyone.
import { CLINIC_DAY } from '../lib/clinic'
import { shortDate } from '../lib/format'
import type { IntakeFormRow } from '../lib/types'

type Props = { visits: IntakeFormRow[]; selected: number; onSelect: (index: number) => void }

export function VisitTabs({ visits, selected, onSelect }: Props) {
  return (
    <div className="visit-tabs" role="tablist" aria-label="Visits">
      {visits.map((v, i) => (
        <button
          key={v.id}
          type="button"
          role="tab"
          aria-selected={i === selected}
          className={i === selected ? 'visit-tab selected' : 'visit-tab'}
          onClick={() => onSelect(i)}
        >
          {v.visit_date === CLINIC_DAY ? 'Today' : shortDate(v.visit_date)}
          {v.scan_file && <span className="dot" title="Has a scanned form" />}
        </button>
      ))}
    </div>
  )
}
