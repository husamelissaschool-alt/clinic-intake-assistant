type Props = { email?: string; onSignOut?: () => void }

export function Sidebar({ email, onSignOut }: Props) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="logo" aria-hidden="true">+</span>
        <div>
          <strong>Harbor Clinic</strong>
          <small>Intake assistant</small>
        </div>
      </div>
      <nav aria-label="Sections">
        <a className="active" href="#front-desk">Front desk</a>
        <a href="#patients">Patients</a>
      </nav>
      <p className="disclaimer">A teaching example with fictional patients. Not a medical product.</p>
      <div className="nurse">
        <span className="avatar">RA</span>
        <div>
          <strong>Rosa Alvarez, RN</strong>
          <small>{email ?? 'Front desk nurse'}</small>
        </div>
      </div>
      {onSignOut && <button className="link" onClick={onSignOut}>Sign out</button>}
    </aside>
  )
}
