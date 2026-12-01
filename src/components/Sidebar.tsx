// The left column: clinic name, section links, the disclaimer and the nurse on duty.
// Only one section exists so far. A link for a later week is added when its page exists.
export function Sidebar() {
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
      </nav>
      <p className="disclaimer">A teaching example with fictional patients. Not a medical product.</p>
      <div className="nurse">
        <span className="avatar">RA</span>
        <div>
          <strong>Rosa Alvarez, RN</strong>
          <small>Front desk nurse</small>
        </div>
      </div>
    </aside>
  )
}
