// The bar across the top: clinic name, section links, and a slot on the right for the page's
// own controls. Only one section exists so far. A link for a later week is added when its page
// exists.
import type { ReactNode } from 'react'
import { Logo } from './Logo'

/** `actions` is whatever the page wants on the right. The baseline leaves it empty. */
export function TopBar({ actions }: { actions?: ReactNode }) {
  return (
    <header className="topbar">
      <div className="brand">
        <Logo />
        <strong>Harbor Clinic</strong>
        <small>Intake assistant</small>
      </div>
      <nav aria-label="Sections">
        <a className="active" href="#front-desk">Front desk</a>
      </nav>
      <div className="topbar-actions">{actions}</div>
    </header>
  )
}
