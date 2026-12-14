// NEW IN WEEK 8 (December 14). This file did not exist before.
//
// The three versions of the Read the scan instructions, for the dropdown beside Run scoring again
// in the Scores panel: the same model, the same schema, the same checks; only the instructions
// change, and for one version the pictures the model is shown. Each prompt is a plain text file in
// server/prompts/, read again for every run, so an edit there counts on the next run without a
// restart. The nurse's own Read the scan button is not here: it always uses the original.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { READ_VERSIONS, type ReadVersionKey } from '../src/lib/readVersions.ts'
import type { InputPart } from './gemini.ts'
import type { ReadVersion } from './readScan.ts'

const here = dirname(fileURLToPath(import.meta.url))

/** The file behind each version. The original is the file the nurse's button reads too. */
export const FILES: Record<ReadVersionKey, string> = {
  original: 'read-scan.txt',
  example: 'read-scan-example.txt',
  unclear: 'read-scan-unclear.txt',
}

/** The sample form the example version shows: a walk-in, not one of the twelve scored patients, so the example is never one of the answers. */
export const EXAMPLE_SCAN = join(here, '..', 'public', 'paper', 'walk-in-omar-haddad.jpg')

export const promptFile = (key: ReadVersionKey): string => join(here, 'prompts', FILES[key])

/** One version, ready for readScan: its instructions, and for the example version the sample picture sent before the scan. */
export function readVersion(key: ReadVersionKey): ReadVersion {
  const prompt = readFileSync(promptFile(key), 'utf8').trim()
  const before: InputPart[] =
    key === 'example'
      ? [{ type: 'text', text: 'The sample form from the instructions:' }, { type: 'image', data: readFileSync(EXAMPLE_SCAN).toString('base64'), mime_type: 'image/jpeg' }]
      : []
  return { name: READ_VERSIONS.find((v) => v.key === key)!.name, prompt, before }
}
