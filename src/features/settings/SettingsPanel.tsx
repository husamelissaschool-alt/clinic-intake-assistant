// NEW IN WEEK 2. This file did not exist in the baseline.
//
// The Settings panel: where the person running the app pastes their own Gemini key, once.
// The key goes to the server and is stored there. The panel shows only whether a key exists and
// its last four characters. The input is a password field so the key is not on screen in class.
import { useState, type FormEvent } from 'react'
import { saveGeminiKey, type SettingsInfo } from './settings'

type Props = {
  info: SettingsInfo | null // what the server last told us, or null while loading
  onChange: (info: SettingsInfo) => void // called after a save, so the page can update
  onClose: () => void
}

/** Where to get a key. Google's AI Studio gives one free with a Google account. */
const KEY_PAGE = 'https://aistudio.google.com/apikey'

export function SettingsPanel({ info, onChange, onClose }: Props) {
  const [key, setKey] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  /** Sends what is in the box to the server. An empty box with Remove clears the saved key. */
  async function submit(value: string, e?: FormEvent) {
    e?.preventDefault()
    setBusy(true)
    setError('')
    try {
      onChange(await saveGeminiKey(value))
      setKey('')
    } catch (err) {
      setError((err as Error).message)
    }
    setBusy(false)
  }

  const status = !info
    ? 'Loading.'
    : !info.geminiKey.saved
      ? 'No key saved. The Summarize button will not work until you add one.'
      : info.geminiKey.source === 'environment'
        ? `Using the key from the GEMINI_API_KEY environment variable (ends in ${info.geminiKey.hint}).`
        : `A key is saved on this computer (ends in ${info.geminiKey.hint}).`

  return (
    <div className="settings-backdrop" onClick={onClose}>
      {/* Clicks inside the panel must not close it, so they stop here. */}
      <form className="card settings" onClick={(e) => e.stopPropagation()} onSubmit={(e) => submit(key, e)} aria-label="Settings">
        <div className="card-head">
          <h2>Settings</h2>
          <button type="button" className="link dark" onClick={onClose}>Close</button>
        </div>
        <p className="muted">
          The assistant uses {info?.model ?? 'Gemini'} through your own Google key. Get a free key at{' '}
          <a href={KEY_PAGE} target="_blank" rel="noreferrer">aistudio.google.com/apikey</a>, paste it here and save.
          It is stored on this computer by the server, in a file Git ignores. The page never keeps it.
        </p>
        <p className="notice">{status}</p>
        <label>
          Gemini API key
          <input
            type="password"
            autoComplete="off"
            placeholder="Paste a key"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            disabled={busy || info?.geminiKey.source === 'environment'}
          />
        </label>
        {error && <p className="notice error">{error}</p>}
        <div className="actions">
          <button className="primary" disabled={busy || key.trim() === ''}>Save key</button>
          {info?.geminiKey.source === 'settings' && (
            <button type="button" className="secondary" disabled={busy} onClick={() => submit('')}>Remove saved key</button>
          )}
        </div>
      </form>
    </div>
  )
}
