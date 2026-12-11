// The row of visits: today's first, then the earlier ones. Clicking one shows that visit's form.
// A patient with one visit shows one tab, so the row reads the same way for everyone. Until Week 6
// the row sat under the patient's name; now it sits at the top of the Intake form tab, and every
// other tab follows the visit chosen here.
import { CLINIC_DAY } from '../lib/clinic'
import { shortDate } from '../lib/format'
import type { IntakeFormRow } from '../lib/types'

type Props = {
  visits: IntakeFormRow[]
  selected: number
  onSelect: (index: number) => void
  /** Week 6: a small word in front of the dates, so the row says what it is. */
  label?: string
}

export function VisitTabs({ visits, selected, onSelect, label }: Props) {
  return (
    <div className="visit-tabs" role="tablist" aria-label="Visits">
      {label && <span className="visit-tabs-label">{label}</span>}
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
