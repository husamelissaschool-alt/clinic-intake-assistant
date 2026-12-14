// NEW IN WEEK 8 (December 14). This file did not exist before.
//
// The three versions of the Read the scan instructions that the Scores panel can score with. The
// page and the server share this list, so the dropdown and the route name the same three things.
// The instructions themselves are text files in server/prompts/ (see server/readScanVersions.ts).
export const READ_VERSIONS = [
  { key: 'original', name: 'Original', about: 'the instructions the app uses today.' },
  { key: 'example', name: 'With an example form', about: 'adds one filled-in form and its correct answers, so Gemini sees what good output looks like.' },
  { key: 'unclear', name: 'Say unclear', about: 'tells Gemini to write unclear in a box it cannot read, instead of guessing.' },
] as const

export type ReadVersionKey = (typeof READ_VERSIONS)[number]['key']

export const isReadVersionKey = (value: unknown): value is ReadVersionKey => READ_VERSIONS.some((v) => v.key === value)

/** The name shown for a saved run. A run saved without a version, by the command or by the course, used the original. */
export const readVersionName = (key: string | undefined): string => READ_VERSIONS.find((v) => v.name === key || v.key === key)?.name ?? 'Original'
