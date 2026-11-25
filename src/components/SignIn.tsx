import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'

/** Shown only when the app is connected to Supabase and nobody is signed in. */
export function SignIn() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error } = await supabase!.auth.signInWithPassword({ email, password })
    if (error) setError('That email and password did not work.')
    setBusy(false)
  }

  return (
    <div className="signin">
      <form className="card" onSubmit={submit}>
        <h1>Harbor Clinic</h1>
        <p className="muted">Sign in with the nurse account you created in your Supabase project.</p>
        <label>Email<input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label>Password<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        {error && <p className="notice error">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? 'Signing in' : 'Sign in'}</button>
        <p className="disclaimer dark">A teaching example with fictional patients. Not a medical product.</p>
      </form>
    </div>
  )
}
