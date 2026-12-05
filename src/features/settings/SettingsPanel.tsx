// The Settings panel. In the baseline it only says which version of the app this is, from
// src/about.ts. Later weeks add their settings under the description.
import { ABOUT } from '../../about'

type Props = {
  onClose: () => void
}

export function SettingsPanel({ onClose }: Props) {
  return (
    <div className="settings-backdrop" onClick={onClose}>
      {/* Clicks inside the panel must not close it, so they stop here. */}
      <section className="card settings" onClick={(e) => e.stopPropagation()} aria-label="Settings">
        {/* Which version this is. The text is in src/about.ts, which each week updates. */}
        <div className="card-head">
          <div className="about-head">
            <h2>{ABOUT.app}</h2>
            <span className="pill">{ABOUT.week}</span>
          </div>
          <button type="button" className="link dark" onClick={onClose}>Close</button>
        </div>
        <div className="about" aria-label="About this version">
          <h3>{ABOUT.feature}</h3>
          <p className="muted">{ABOUT.description}</p>
        </div>
      </section>
    </div>
  )
}
