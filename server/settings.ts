// NEW IN WEEK 2. This file did not exist in the baseline.
//
// Where the Gemini key lives: in server/data/settings.json, a file Git ignores, next to the
// database. The page sends the key here once (through the Settings panel) and the server uses it
// on every model call. The page can ask whether a key is saved and see its last four characters,
// but it can never read the key back in full.
//
// A key in the environment variable GEMINI_API_KEY wins over the file, for people who prefer to
// set it in a terminal.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
/** The settings file. The data folder is ignored by Git, so the key never reaches the repository. */
export const SETTINGS_PATH = join(here, 'data', 'settings.json')

/** What the file holds. More settings can join the key in later weeks. */
export type Settings = { geminiApiKey?: string }

/** What the page is allowed to know about the key: whether one exists, where from, and a hint. */
export type KeyStatus = {
  saved: boolean
  source: 'settings' | 'environment' | null
  /** The last four characters, so a nurse can tell which key is in use without seeing it. */
  hint: string
}

/** Reads the settings file. A missing or unreadable file counts as empty settings. */
export function readSettings(path: string = SETTINGS_PATH): Settings {
  if (!existsSync(path)) return {}
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as Settings
  } catch {
    return {}
  }
}

/** Writes the settings file, creating the data folder if needed. */
export function writeSettings(settings: Settings, path: string = SETTINGS_PATH): void {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, JSON.stringify(settings, null, 2) + '\n')
}

/** The key to use for a model call, or undefined when there is none. Environment first, then file. */
export function getGeminiKey(path: string = SETTINGS_PATH): string | undefined {
  return process.env.GEMINI_API_KEY || readSettings(path).geminiApiKey || undefined
}

/** What to tell the page about the key. Never includes the key itself. */
export function keyStatus(path: string = SETTINGS_PATH): KeyStatus {
  if (process.env.GEMINI_API_KEY) return { saved: true, source: 'environment', hint: process.env.GEMINI_API_KEY.slice(-4) }
  const key = readSettings(path).geminiApiKey
  if (key) return { saved: true, source: 'settings', hint: key.slice(-4) }
  return { saved: false, source: null, hint: '' }
}
