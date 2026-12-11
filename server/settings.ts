// NEW IN WEEK 2. This file did not exist in the baseline.
//
// Where the Gemini key and the model name live: in server/data/settings.json, a file Git
// ignores, next to the database. The page sends them through the Settings panel and the server
// uses them on every model call. The page can ask whether a key is saved and see its last four
// characters, but it can never read the key back in full.
//
// Each value has three layers, highest first: an environment variable (GEMINI_API_KEY,
// GEMINI_MODEL) for people who prefer a terminal, then the settings file, then the default.
// The key has no default. The model's default is the constant in gemini.ts, so a fresh copy of
// the project works with no settings at all, and when Google retires that model a student can
// type another name in Settings instead of editing code.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { MODEL as DEFAULT_MODEL } from './gemini.ts'
// ── Week 6 ─────────────────────────────────────────────────────────────────────────────────────
import { RULES_PER_QUERY } from './retrieval.ts'
// ── end Week 6 ─────────────────────────────────────────────────────────────────────────────────

const here = dirname(fileURLToPath(import.meta.url))
/** The settings file. The data folder is ignored by Git, so the key never reaches the repository. */
export const SETTINGS_PATH = join(here, 'data', 'settings.json')

/** What the file holds. More settings can join these in later weeks. */
export type Settings = {
  geminiApiKey?: string
  geminiModel?: string
  // ── Week 4 ───────────────────────────────────────────────────────────────────────────────────
  /** The teaching control: which of the four review prompts the Review intake button uses. */
  reviewPromptVersion?: number
  // ── end Week 4 ───────────────────────────────────────────────────────────────────────────────
  // ── Week 5 ───────────────────────────────────────────────────────────────────────────────────
  /** The teaching control: how much of the conversation Ask about this patient sends with a question. */
  chatHistory?: string
  // ── end Week 5 ───────────────────────────────────────────────────────────────────────────────
  // ── Week 6 ───────────────────────────────────────────────────────────────────────────────────
  /** The teaching control: how many passages each query of the form may send, 1 to 3. */
  rulesPerQuery?: number
  // ── end Week 6 ───────────────────────────────────────────────────────────────────────────────
}

// ── Week 6 ─────────────────────────────────────────────────────────────────────────────────────
export type RulesPerQuery = 1 | 2 | 3

export function isRulesPerQuery(value: unknown): value is RulesPerQuery {
  return value === 1 || value === 2 || value === 3
}

/** The Rules per query setting in use. Anything missing or unknown means the app's own, RULES_PER_QUERY. */
export function getRulesPerQuery(path: string = SETTINGS_PATH): RulesPerQuery {
  const v = readSettings(path).rulesPerQuery
  return isRulesPerQuery(v) ? v : (RULES_PER_QUERY as RulesPerQuery)
}
// ── end Week 6 ─────────────────────────────────────────────────────────────────────────────────

// ── Week 5 ─────────────────────────────────────────────────────────────────────────────────────
/** How much of the conversation to send: all of it (the app's own), the last 3 exchanges, or none. */
export type ChatHistorySetting = 'all' | 'last3' | 'none'

export function isChatHistorySetting(value: unknown): value is ChatHistorySetting {
  return value === 'all' || value === 'last3' || value === 'none'
}

/** The History sent setting in use. Anything missing or unknown means all of it. */
export function getChatHistory(path: string = SETTINGS_PATH): ChatHistorySetting {
  const v = readSettings(path).chatHistory
  return isChatHistorySetting(v) ? v : 'all'
}
// ── end Week 5 ─────────────────────────────────────────────────────────────────────────────────

// ── Week 4 ─────────────────────────────────────────────────────────────────────────────────────
/** The review prompt version in use: 1 to 4. The app's own version is 4, the only one code can check. */
export function getReviewVersion(path: string = SETTINGS_PATH): 1 | 2 | 3 | 4 {
  const v = readSettings(path).reviewPromptVersion
  return v === 1 || v === 2 || v === 3 ? v : 4
}
// ── end Week 4 ─────────────────────────────────────────────────────────────────────────────────

/** What the page is allowed to know about the key: whether one exists, where from, and a hint. */
export type KeyStatus = {
  saved: boolean
  source: 'settings' | 'environment' | null
  /** The last four characters, so a nurse can tell which key is in use without seeing it. */
  hint: string
}

/** What the page knows about the model: the name in use, where it came from, and the default. */
export type ModelStatus = {
  name: string
  source: 'settings' | 'environment' | 'default'
  default: string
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

/** The model to call. Environment first, then the settings file, then the default in gemini.ts. */
export function getGeminiModel(path: string = SETTINGS_PATH): string {
  return process.env.GEMINI_MODEL || readSettings(path).geminiModel || DEFAULT_MODEL
}

/** What to tell the page about the model. The name is not secret, so it is shown in full. */
export function modelStatus(path: string = SETTINGS_PATH): ModelStatus {
  if (process.env.GEMINI_MODEL) return { name: process.env.GEMINI_MODEL, source: 'environment', default: DEFAULT_MODEL }
  const model = readSettings(path).geminiModel
  if (model) return { name: model, source: 'settings', default: DEFAULT_MODEL }
  return { name: DEFAULT_MODEL, source: 'default', default: DEFAULT_MODEL }
}
