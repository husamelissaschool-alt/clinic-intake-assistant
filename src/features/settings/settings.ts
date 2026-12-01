// NEW IN WEEK 2. This file did not exist in the baseline.
//
// The browser side of Settings: two small requests to the server. The page can send a key and ask
// whether one is saved. It can never read a saved key back; the server only ever returns a hint.
export type SettingsInfo = {
  /** The model the server will call. Shown so the nurse knows what is answering. */
  model: string
  geminiKey: { saved: boolean; source: 'settings' | 'environment' | null; hint: string }
}

/** Asks the server what it knows: the model name and whether a key is saved. */
export async function loadSettings(): Promise<SettingsInfo> {
  const response = await fetch('/api/settings')
  if (!response.ok) throw new Error('Could not load the settings.')
  return (await response.json()) as SettingsInfo
}

/** Sends a key to the server to keep. An empty string removes the saved key. */
export async function saveGeminiKey(key: string): Promise<SettingsInfo> {
  const response = await fetch('/api/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ geminiApiKey: key }),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Error(typeof data?.error === 'string' ? data.error : 'Could not save the key.')
  return data as SettingsInfo
}
