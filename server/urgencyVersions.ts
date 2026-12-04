// NEW IN WEEK 4. This file did not exist before.
//
// The four versions of the urgency prompt, one per step of the week's staircase (slide 8). Each
// prompt is a plain text file in server/prompts/, so you can open two side by side and read what a
// step added. This file is the table beside them: which file, how much the model may think, how
// long one attempt may take, and whether the answer must fit the schema.
//
// A prompt is kept like code (slide 33): one current version on the server, saved with the code,
// tested when the model changes. The page never sends a prompt. It can only say which saved
// version to use, through the teaching control in Settings.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { CallLimits } from './callModel.ts'
import { INTAKE_SCHEMA } from './intakeSchema.ts'
import type { Feature } from './usage.ts'

export type UrgencyVersion = 1 | 2 | 3 | 4

export type VersionInfo = {
  version: UrgencyVersion
  /** The step's name, as the staircase slide gives it. */
  name: string
  /** The prompt file in server/prompts/. */
  file: string
  /** The name of this step in the AI usage panel, so each step's cost can be seen on its own. */
  feature: Feature
  /** True for the one version whose answer code can check. */
  structured: boolean
  limits: CallLimits
}

/** The Week 3 retry rules, the same for every version. */
const RETRY = { maxAttempts: 3, firstPauseMs: 1000, jitterMs: 500 }

export const VERSIONS: Record<UrgencyVersion, VersionInfo> = {
  1: {
    version: 1,
    name: 'Zero-shot',
    file: 'urgency-1-zero-shot.txt',
    feature: 'Urgency v1 zero-shot',
    structured: false,
    limits: { ...RETRY, maxOutputTokens: 1000, timeoutMs: 10_000, thinkingLevel: 'minimal' },
  },
  2: {
    version: 2,
    name: 'Few-shot',
    file: 'urgency-2-few-shot.txt',
    feature: 'Urgency v2 few-shot',
    structured: false,
    limits: { ...RETRY, maxOutputTokens: 1000, timeoutMs: 10_000, thinkingLevel: 'minimal' },
  },
  3: {
    version: 3,
    name: 'Reasoning',
    file: 'urgency-3-reasoning.txt',
    feature: 'Urgency v3 reasoning',
    structured: false,
    limits: {
      ...RETRY,
      // The output cap counts the thinking tokens too. A 1000-token cap at a high thinking level
      // would cut the answer off before it began, so there is room for the thinking here.
      maxOutputTokens: 4000,
      // The model finishes thinking before the first word of the answer (slide 22). A high level on
      // a short form has been seen to take several seconds, and a timeout here would be our own
      // setting failing, not the model, so this version waits longer than the others.
      timeoutMs: 30_000,
      thinkingLevel: 'high',
    },
  },
  4: {
    version: 4,
    name: 'Structured output',
    file: 'urgency-4-structured.txt',
    feature: 'Structured intake',
    structured: true,
    // Step 4 builds on step 3: the same thinking level and time limit, plus the schema.
    limits: { ...RETRY, maxOutputTokens: 4000, timeoutMs: 30_000, thinkingLevel: 'high', responseSchema: INTAKE_SCHEMA },
  },
}

/** The version the app uses unless the teaching control says otherwise: the one code can check. */
export const DEFAULT_VERSION: UrgencyVersion = 4

export function isVersion(value: unknown): value is UrgencyVersion {
  return value === 1 || value === 2 || value === 3 || value === 4
}

const promptsFolder = join(dirname(fileURLToPath(import.meta.url)), 'prompts')
const cache = new Map<UrgencyVersion, string>()

/** The text of one version's prompt. Read from its file once, then kept. */
export function readPrompt(version: UrgencyVersion): string {
  let text = cache.get(version)
  if (text === undefined) {
    text = readFileSync(join(promptsFolder, VERSIONS[version].file), 'utf8').trim()
    cache.set(version, text)
  }
  return text
}
