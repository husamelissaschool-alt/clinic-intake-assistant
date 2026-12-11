// The scanned paper form, shown beside the typed form. The nurse reads from it while typing a new
// patient in, and can open it again later from the patient's page. An image is shown with a zoom
// control; a PDF is shown by the browser's own viewer.
import { useState } from 'react'

type Props = {
  /** Where the scan comes from: a saved visit (/api/scans/<id>) or a file just picked (an object URL). */
  src: string
  type: string            // image/jpeg, application/pdf, ...
  title: string
  /** Hide the pane. Left out in the Week 6 tab, where the tab row does that job. */
  onClose?: () => void
  /** Week 6: true inside the tabbed panel, where the pane is not a card of its own. */
  inTab?: boolean
}

const ZOOMS = [1, 1.5, 2]

export function ScanPane({ src, type, title, onClose, inTab }: Props) {
  const [zoom, setZoom] = useState(0)
  const isPdf = type === 'application/pdf'
  return (
    <aside className={inTab ? 'scan in-tab' : 'card scan'} aria-label="Scanned form">
      <div className="card-head">
        <h2>{title}</h2>
        <span className="scan-actions">
          {!isPdf && (
            <button type="button" className="link dark" onClick={() => setZoom((z) => (z + 1) % ZOOMS.length)}>
              Zoom {ZOOMS[zoom] * 100}%
            </button>
          )}
          <a className="link dark" href={src} target="_blank" rel="noreferrer">Open</a>
          {onClose && <button type="button" className="link dark" onClick={onClose}>Hide</button>}
        </span>
      </div>
      <div className="scan-view">
        {isPdf ? (
          <iframe src={src} title={title} />
        ) : (
          <img src={src} alt={title} style={{ width: `${ZOOMS[zoom] * 100}%` }} />
        )}
      </div>
    </aside>
  )
}
