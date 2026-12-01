// NEW IN WEEK 2. This file did not exist in the baseline.
//
// The browser side of Settings: two small requests to the server. The page can send a key and a
// model name, and ask what is in use. It can never read a saved key back; the server only ever
// returns a hint. The model name is not secret, so it comes back in full.
export type SettingsInfo = {
  /** The model the server will call, where that choice came from, and the built-in default. */
  model: { name: string; source: 'settings' | 'environment' | 'default'; default: string }
  geminiKey: { saved: boolean; source: 'settings' | 'environment' | null; hint: string }
}

/** What the panel can change. A field left out is not touched; an empty string removes the saved value. */
export type SettingsChanges = { geminiApiKey?: string; geminiModel?: string }

/** Asks the server what it knows: the model in use and whether a key is saved. */
export async function loadSettings(): Promise<SettingsInfo> {
  const response = await fetch('/api/settings')
  if (!response.ok) throw new Error('Could not load the settings.')
  return (await response.json()) as SettingsInfo
}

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
