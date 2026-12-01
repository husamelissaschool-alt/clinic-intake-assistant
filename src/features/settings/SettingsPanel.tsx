// The Settings panel. In the baseline it only says which version of the app this is, from
// src/about.ts. Week 2 adds a Settings section under it, where the person running the app pastes
// their own Gemini key, once, and can change which model is called. Both go to the server and are
// stored there. The panel shows only whether a key exists and its last four characters. The key
// input is a password field so the key is not on screen in class.
//
// Every Week 2 change in this file sits between a "Week 2" and an "end Week 2" marker.
import { ABOUT } from '../../about'
// ── Week 2 ─────────────────────────────────────────────────────────────────────────────────────
import { useEffect, useState, type FormEvent } from 'react'
import { saveSettings, type SettingsInfo } from './settings'
// ── end Week 2 ─────────────────────────────────────────────────────────────────────────────────

type Props = {
  onClose: () => void
  // ── Week 2 ───────────────────────────────────────────────────────────────────────────────────
  info: SettingsInfo | null // what the server last told us, or null while loading
  onChange: (info: SettingsInfo) => void // called after a save, so the page can update
  // ── end Week 2 ───────────────────────────────────────────────────────────────────────────────
}

// ── Week 2 ─────────────────────────────────────────────────────────────────────────────────────
/** Where to get a key. Google's AI Studio gives one free with a Google account. */
const KEY_PAGE = 'https://aistudio.google.com/apikey'
/** Where Google lists the models that exist today and their names. */
const MODELS_PAGE = 'https://ai.google.dev/gemini-api/docs/models'
/** Where Google says which models have a free tier. Pick one marked "Free of charge". */
const PRICING_PAGE = 'https://ai.google.dev/gemini-api/docs/pricing'
// ── end Week 2 ─────────────────────────────────────────────────────────────────────────────────

export function SettingsPanel({ onClose, info, onChange }: Props) {
  // ── Week 2 ───────────────────────────────────────────────────────────────────────────────────
  const [key, setKey] = useState('')
  const [model, setModel] = useState(info?.model.name ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // When the server's answer arrives after the panel opened, show the model name it reports.
  useEffect(() => {
    if (info) setModel(info.model.name)
  }, [info])

  /** Sends the changes to the server. Nothing is sent for a field that did not change. */
  async function save(e?: FormEvent) {
    e?.preventDefault()
    const changes: { geminiApiKey?: string; geminiModel?: string } = {}
    if (key.trim()) changes.geminiApiKey = key
    // Typing the default name, or nothing, means "use the default": send an empty string, which
    // removes the saved name so the server falls back to the constant in gemini.ts.
    if (info && model.trim() !== info.model.name) changes.geminiModel = model.trim() === info.model.default ? '' : model
    if (Object.keys(changes).length === 0) return
    await send(changes)
    setKey('')
  }

  /** One request to the server, with the error shown in the panel if it refuses. */
  async function send(changes: { geminiApiKey?: string; geminiModel?: string }) {
    setBusy(true)
    setError('')
    try {
      onChange(await saveSettings(changes))
    } catch (err) {
      setError((err as Error).message)
    }
    setBusy(false)
  }

  const keyStatus = !info
    ? 'Loading.'
    : !info.geminiKey.saved
      ? 'No key saved. The Summarize button will not work until you add one.'
      : info.geminiKey.source === 'environment'
        ? `Using the key from the GEMINI_API_KEY environment variable (ends in ${info.geminiKey.hint}).`
        : `A key is saved on this computer (ends in ${info.geminiKey.hint}).`

  const modelStatus = !info
    ? ''
    : info.model.source === 'default'
      ? `Using the default model, ${info.model.default}.`
      : info.model.source === 'environment'
        ? `Using ${info.model.name} from the GEMINI_MODEL environment variable.`
        : `Using ${info.model.name}, saved on this computer. The default is ${info.model.default}.`

  const fromEnvironment = (source: string | null | undefined) => source === 'environment'
  // ── end Week 2 ───────────────────────────────────────────────────────────────────────────────

  return (
    <div className="settings-backdrop" onClick={onClose}>
      {/* Clicks inside the panel must not close it, so they stop here. */}
      <section className="card settings" onClick={(e) => e.stopPropagation()} aria-label="Settings">
        {/* Which version this is comes first. The text is in src/about.ts, which each week updates. */}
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

        {/* ── Week 2: the settings themselves. The baseline has nothing to set. */}
        <form className="settings-form" onSubmit={save}>
          <h2 className="settings-title">Settings</h2>

          <h3>Gemini API key</h3>
          <p className="muted">
            The assistant uses Gemini through your own Google key. Get a free key at{' '}
            <a href={KEY_PAGE} target="_blank" rel="noreferrer">aistudio.google.com/apikey</a>, paste it here and save.
            It is stored on this computer by the server, in a file Git ignores. The page never keeps it.
          </p>
          <p className="notice">{keyStatus}</p>
          <label>
            Gemini API key
            <input
              type="password"
              autoComplete="off"
              placeholder="Paste a key"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              disabled={busy || fromEnvironment(info?.geminiKey.source)}
            />
          </label>

          <h3>Model</h3>
          <p className="muted">
            Models get retired. If the assistant says the model is not available, type the ID of a current one
            from <a href={MODELS_PAGE} target="_blank" rel="noreferrer">Google's model list</a> and save. Pick a model marked
            Stable, and check that <a href={PRICING_PAGE} target="_blank" rel="noreferrer">the pricing page</a> shows it as
            free of charge. Leave it as the default otherwise.
          </p>
          {modelStatus && <p className="notice">{modelStatus}</p>}
          <label>
            Model name
            <span className="field-row">
              <input
                type="text"
                autoComplete="off"
                spellCheck={false}
                placeholder={info?.model.default ?? 'gemini-…'}
                value={model}
                onChange={(e) => setModel(e.target.value)}
                disabled={busy || !info || fromEnvironment(info.model.source)}
              />
              {info && info.model.source !== 'environment' && model !== info.model.default && (
                <button type="button" className="link dark" onClick={() => setModel(info.model.default)}>Use default</button>
              )}
            </span>
          </label>

          {error && <p className="notice error">{error}</p>}
          <div className="actions">
            <button className="primary" disabled={busy || (key.trim() === '' && (!info || model.trim() === info.model.name))}>Save</button>
            {info?.geminiKey.source === 'settings' && (
              <button type="button" className="secondary" disabled={busy} onClick={() => send({ geminiApiKey: '' })}>Remove saved key</button>
            )}
          </div>
        </form>
        {/* ── end Week 2 */}
      </section>
    </div>
  )
}
