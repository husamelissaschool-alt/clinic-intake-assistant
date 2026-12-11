// The Settings panel. In the baseline it only says which version of the app this is, from
// src/about.ts. Week 2 adds a Settings section under it, where the person running the app pastes
// their own Gemini key, once, and can change which model is called. Both go to the server and are
// stored there. The panel shows only whether a key exists and its last four characters. The key
// input is a password field so the key is not on screen in class.
//
// Every Week 2 change in this file sits between a "Week 2" and an "end Week 2" marker.
//
// Week 3 adds a Test connection section under Model: one small real call that proves the key and
// the model name work before anyone relies on them. Its changes sit between Week 3 markers.
//
// Week 4 adds a teaching control: which of the four review prompts the Review intake button uses.
// It is a setting saved on the server, like the model name; the page never sends a prompt. Its
// changes sit between Week 4 markers. Week 5 adds a second one, History sent, between Week 5 markers.
//
// Week 6 adds a Clinic documents section (the state of the index and the Index documents button) and
// a third teaching control, Rules per query, between Week 6 markers.
import { ABOUT } from '../../about'
// ── Week 2 ─────────────────────────────────────────────────────────────────────────────────────
import { useEffect, useState, type FormEvent } from 'react'
import { saveSettings, type SettingsChanges, type SettingsInfo } from './settings'
// ── end Week 2 ─────────────────────────────────────────────────────────────────────────────────
// ── Week 3 ─────────────────────────────────────────────────────────────────────────────────────
import { testConnection } from './settings'
// ── end Week 3 ─────────────────────────────────────────────────────────────────────────────────
// ── Week 5 ─────────────────────────────────────────────────────────────────────────────────────
import type { ChatHistory } from './settings'
// ── end Week 5 ─────────────────────────────────────────────────────────────────────────────────
// ── Week 6 ─────────────────────────────────────────────────────────────────────────────────────
import { indexDocuments, loadDocuments, type DocumentsInfo, type IndexReport } from '../documents/documents'
// ── end Week 6 ─────────────────────────────────────────────────────────────────────────────────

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

  // ── Week 4 ───────────────────────────────────────────────────────────────────────────────────
  const [version, setVersion] = useState(info?.reviewPromptVersion ?? 4)
  useEffect(() => {
    if (info) setVersion(info.reviewPromptVersion)
  }, [info])
  const versionChanged = info !== null && version !== info.reviewPromptVersion
  // ── end Week 4 ───────────────────────────────────────────────────────────────────────────────
  // ── Week 5 ───────────────────────────────────────────────────────────────────────────────────
  const [history, setHistory] = useState<ChatHistory>(info?.chatHistory ?? 'all')
  useEffect(() => {
    if (info) setHistory(info.chatHistory)
  }, [info])
  const historyChanged = info !== null && history !== info.chatHistory
  // ── end Week 5 ───────────────────────────────────────────────────────────────────────────────
  // ── Week 6 ───────────────────────────────────────────────────────────────────────────────────
  const [perQuery, setPerQuery] = useState(info?.rulesPerQuery ?? 2)
  useEffect(() => {
    if (info) setPerQuery(info.rulesPerQuery)
  }, [info])
  const perQueryChanged = info !== null && perQuery !== info.rulesPerQuery

  // The clinic documents: what the index holds, loaded when the panel opens, and the last run's report.
  const [documents, setDocuments] = useState<DocumentsInfo | null>(null)
  const [indexing, setIndexing] = useState<{ state: 'idle' | 'running' | 'done' | 'error'; text: string }>({ state: 'idle', text: '' })
  useEffect(() => {
    loadDocuments().then(setDocuments).catch(() => setDocuments(null))
  }, [])

  /** Runs when the person clicks Index documents. One run on the server; the result is a sentence. */
  async function runIndex() {
    setIndexing({ state: 'running', text: 'Reading the documents and embedding the passages that changed. A first run takes several seconds.' })
    try {
      const { report, state } = await indexDocuments()
      setDocuments((d) => (d ? { ...d, state } : d))
      setIndexing({ state: 'done', text: describeReport(report) })
    } catch (err) {
      setIndexing({ state: 'error', text: (err as Error).message })
      loadDocuments().then(setDocuments).catch(() => {})
    }
  }

  const documentsStatus = !documents
    ? 'Loading.'
    : !documents.state.indexed
      ? `Not indexed yet. The Check against clinic rules button is off until the documents are indexed with ${documents.embeddingModel}.`
      : !documents.state.currentModel
        ? `Indexed with another model (${documents.state.model}, ${documents.state.dimensions} numbers). The app now uses ${documents.embeddingModel}; index the documents again.`
        : `${documents.state.passages} passages from ${documents.state.documents.length} documents (${documents.state.documents.map((d) => `${d.document}: ${d.passages}`).join('; ')}), ` +
          `indexed with ${documents.state.model} at ${documents.state.dimensions} numbers each, ${new Date(documents.state.indexedAt).toLocaleString()}.`
  // ── end Week 6 ───────────────────────────────────────────────────────────────────────────────

  /** Sends the changes to the server. Nothing is sent for a field that did not change. */
  async function save(e?: FormEvent) {
    e?.preventDefault()
    const changes: SettingsChanges = {}
    if (key.trim()) changes.geminiApiKey = key
    // Typing the default name, or nothing, means "use the default": send an empty string, which
    // removes the saved name so the server falls back to the constant in gemini.ts.
    if (info && model.trim() !== info.model.name) changes.geminiModel = model.trim() === info.model.default ? '' : model
    if (versionChanged) changes.reviewPromptVersion = version // Week 4
    if (historyChanged) changes.chatHistory = history // Week 5
    if (perQueryChanged) changes.rulesPerQuery = perQuery // Week 6
    if (Object.keys(changes).length === 0) return
    await send(changes)
    setKey('')
  }

  /** One request to the server, with the error shown in the panel if it refuses. */
  async function send(changes: SettingsChanges) {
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

  // ── Week 3 ───────────────────────────────────────────────────────────────────────────────────
  // The last test result, shown under the button. 'ok' and 'error' both carry a sentence.
  const [connection, setConnection] = useState<{ state: 'idle' | 'testing' | 'ok' | 'error'; text: string }>({ state: 'idle', text: '' })

  /** Runs when the person clicks Test connection. One real call; the result is a sentence. */
  async function runTest() {
    setConnection({ state: 'testing', text: 'Asking the model for one word.' })
    try {
      const r = await testConnection()
      setConnection({
        state: 'ok',
        text: `Connected. ${r.model} answered in ${r.seconds.toFixed(1)} seconds · ${r.usage.inputTokens} tokens in · ${r.usage.outputTokens} ${r.usage.outputTokens === 1 ? 'token' : 'tokens'} out${r.attempts > 1 ? ` · ${r.attempts} attempts` : ''}.`,
      })
    } catch (err) {
      setConnection({ state: 'error', text: (err as Error).message })
    }
  }
  // ── end Week 3 ───────────────────────────────────────────────────────────────────────────────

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

          {/* ── Week 3: one real call to prove the key and the model name work. */}
          <h3>Test connection</h3>
          <p className="muted">
            Sends one tiny request to the model with the saved key and the model above, and reports what came back.
            A good way to check a new key or a new model name before a patient is waiting.
          </p>
          <div className="actions">
            <button
              type="button"
              className="secondary"
              disabled={busy || !info || !info.geminiKey.saved || connection.state === 'testing'}
              title={info && !info.geminiKey.saved ? 'Save a key first' : undefined}
              onClick={runTest}
            >
              {connection.state === 'testing' ? 'Testing…' : 'Test connection'}
            </button>
          </div>
          {connection.state !== 'idle' && (
            <p className={connection.state === 'error' ? 'notice error' : 'notice'} aria-live="polite">{connection.text}</p>
          )}
          {/* ── end Week 3 */}

          {/* ── Week 4: the teaching control. Which of the four prompts the server uses for Review intake. */}
          <h3>Teaching control: review prompt version</h3>
          <p className="muted">
            For the Week 4 demonstration. The app's own version is 4, the only one whose answer code can check.
            Versions 1 to 3 return text for a person to read, with no label. The prompts are the four files in{' '}
            <code>server/prompts/</code>; the page only says which saved one to use.
          </p>
          <label>
            Prompt version
            <select value={version} onChange={(e) => setVersion(Number(e.target.value))} disabled={busy || !info}>
              <option value={1}>1 · Zero-shot: clear instructions, no examples</option>
              <option value={2}>2 · Few-shot: the same instructions with worked cases</option>
              <option value={3}>3 · Reasoning: the flags and the reason first, and a higher thinking level</option>
              <option value={4}>4 · Structured output: a schema, and checks in our code (the app's own)</option>
            </select>
          </label>
          {/* ── end Week 4 */}
          {/* ── Week 5: the second teaching control. How much of the conversation goes with each question. */}
          <h3>Teaching control: history sent</h3>
          <p className="muted">
            For the Week 5 demonstration. The model remembers nothing between questions, so the server sends the
            conversation again with every question. With None, a question like "When did she last take it?" arrives
            without the question that said what "it" is.
          </p>
          <label>
            History sent
            <select value={history} onChange={(e) => setHistory(e.target.value as ChatHistory)} disabled={busy || !info}>
              <option value="all">All of it (the app's own, up to 20 exchanges)</option>
              <option value="last3">The last 3 exchanges</option>
              <option value="none">None: only the form and the new question</option>
            </select>
          </label>
          {/* ── end Week 5 */}
          {/* ── Week 6: the clinic documents and the third teaching control. */}
          <h3>Clinic documents</h3>
          <p className="muted">
            Check against clinic rules searches the two documents in <code>server/documents/clinic/</code>. Indexing reads
            them, splits them into passages and turns each passage into a vector with the embedding model, once, using
            your key. Run it again after editing a document; only the passages that changed are embedded again.
          </p>
          <p className="notice" aria-live="polite">{documentsStatus}</p>
          <div className="actions">
            <button
              type="button"
              className="secondary"
              disabled={busy || !info || !info.geminiKey.saved || indexing.state === 'running'}
              title={info && !info.geminiKey.saved ? 'Save a key first' : undefined}
              onClick={runIndex}
            >
              {indexing.state === 'running' ? 'Indexing…' : documents?.state.indexed ? 'Index documents again' : 'Index documents'}
            </button>
          </div>
          {indexing.state !== 'idle' && (
            <p className={indexing.state === 'error' ? 'notice error' : 'notice'} aria-live="polite">{indexing.text}</p>
          )}

          <h3>Teaching control: rules per query</h3>
          <p className="muted">
            For the Week 6 demonstration. Each medication, allergy and note on the form is one query, and this is how many
            of the closest passages each query may send to the model. The app's own is 2. With 1, a form finds fewer rules
            and a check costs less; with 3, more rules reach the model and more of them do not apply.
          </p>
          <label>
            Rules per query
            <select value={perQuery} onChange={(e) => setPerQuery(Number(e.target.value))} disabled={busy || !info}>
              <option value={1}>1 · Only the closest passage for each line of the form</option>
              <option value={2}>2 · The two closest (the app's own)</option>
              <option value={3}>3 · The three closest</option>
            </select>
          </label>
          {/* ── end Week 6 */}

          {error && <p className="notice error">{error}</p>}
          <div className="actions">
            <button className="primary" disabled={busy || (key.trim() === '' && (!info || model.trim() === info.model.name) && !versionChanged && !historyChanged && !perQueryChanged)}>Save</button>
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

// ── Week 6 ─────────────────────────────────────────────────────────────────────────────────────
/** One sentence about an indexing run, with its numbers. */
function describeReport(r: IndexReport): string {
  const parts = [`${r.passages} passages from ${r.documents} documents are indexed`]
  parts.push(r.embedded === 0 ? 'nothing had changed, so nothing was embedded' : `${r.embedded} embedded now in ${r.batches} ${r.batches === 1 ? 'call' : 'calls'} (${r.inputTokens} tokens in, ${r.seconds.toFixed(1)} seconds)`)
  if (r.unchanged > 0 && r.embedded > 0) parts.push(`${r.unchanged} unchanged`)
  if (r.removed > 0) parts.push(`${r.removed} old ${r.removed === 1 ? 'passage' : 'passages'} removed`)
  return `Done: ${parts.join('; ')}.`
}
// ── end Week 6 ─────────────────────────────────────────────────────────────────────────────────
