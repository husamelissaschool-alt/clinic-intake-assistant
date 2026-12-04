// NEW IN WEEK 2. This file did not exist in the baseline.
//
// The browser side of Settings: two small requests to the server. The page can send a key and a
// model name, and ask what is in use. It can never read a saved key back; the server only ever
// returns a hint. The model name is not secret, so it comes back in full.
//
// Week 3 adds a third request, testConnection(), between Week 3 markers.
export type SettingsInfo = {
  /** The model the server will call, where that choice came from, and the built-in default. */
  model: { name: string; source: 'settings' | 'environment' | 'default'; default: string }
  geminiKey: { saved: boolean; source: 'settings' | 'environment' | null; hint: string }
  // ── Week 4 ───────────────────────────────────────────────────────────────────────────────────
  /** The teaching control: which of the four urgency prompts the server uses, 1 to 4. */
  urgencyPromptVersion: number
  // ── end Week 4 ───────────────────────────────────────────────────────────────────────────────
}

/** What the panel can change. A field left out is not touched; an empty string removes the saved value. */
export type SettingsChanges = { geminiApiKey?: string; geminiModel?: string; urgencyPromptVersion?: number /* Week 4 */ }

/** Asks the server what it knows: the model in use and whether a key is saved. */
export async function loadSettings(): Promise<SettingsInfo> {
  const response = await fetch('/api/settings')
  if (!response.ok) throw new Error('Could not load the settings.')
  return (await response.json()) as SettingsInfo
}

// ── Week 3 ─────────────────────────────────────────────────────────────────────────────────────
/** What a successful test call reports. The model's one-word answer is not included; only the numbers are. */
export type ConnectionResult = {
  model: string
  usage: { inputTokens: number; outputTokens: number; totalTokens: number }
  seconds: number
  attempts: number
}

/** Asks the server to make one tiny real call to the model and report how it went. */
export async function testConnection(): Promise<ConnectionResult> {
  let response: Response
  try {
    response = await fetch('/api/test-connection', { method: 'POST' })
  } catch {
    throw new Error('Could not reach the server. Is npm run dev still running?')
  }
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Error(typeof data?.error === 'string' ? data.error : 'The test did not complete.')
  return data as ConnectionResult
}
// ── end Week 3 ─────────────────────────────────────────────────────────────────────────────────

/** Sends changes to the server to keep. Returns what the server now has. */
export async function saveSettings(changes: SettingsChanges): Promise<SettingsInfo> {
  const response = await fetch('/api/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(changes),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Error(typeof data?.error === 'string' ? data.error : 'Could not save the settings.')
  return data as SettingsInfo
}
