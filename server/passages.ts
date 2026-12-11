// NEW IN WEEK 6. This file did not exist before.
//
// The splitter: how a clinic document becomes passages. A passage is the unit of retrieval. It is
// what gets a vector, what the ranking compares, and what travels to the model as a rule. Three
// things decide how to cut:
//   1. by section first:  a document is split at its "## " headings, so every passage keeps the
//                          name of its document and of its section. A heading is the best name a
//                          passage can have, and a section is where the author drew the lines.
//   2. by size second:    a section longer than PASSAGE_CHARS is cut again at sentence ends into
//                          pieces of at most that many characters.
//   3. with an overlap:   each piece after the first repeats the last OVERLAP_CHARS characters of
//                          the piece before it, so a sentence that straddles a cut is whole in one
//                          of them.
// The numbers are characters and not tokens: the server has no tokenizer, and the Week 1 rule of
// thumb (about four characters a token) is enough. Both numbers can be changed; the index then
// re-splits, re-embedding only the passages whose text changed.
//
// Plain functions, no Express, no database, no model. The documents themselves are the two
// Markdown files in server/documents/clinic/.
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Where the clinic's documents live. The indexer reads every .md file in this folder. */
export const DOCUMENTS_FOLDER = join(dirname(fileURLToPath(import.meta.url)), 'documents', 'clinic')

/**
 * The most characters a passage may hold. About 200 tokens by the Week 1 rule of thumb, so a
 * handful of passages costs about what the form does. Most sections of the two documents fit in
 * one passage at this size.
 */
export const PASSAGE_CHARS = 800

/** The characters a piece repeats from the piece before it: about a sentence. */
export const OVERLAP_CHARS = 120

/** The name under which the text before the first heading is kept. */
export const INTRO_SECTION = 'About this document'

/** One passage, as the splitter produces it. The index adds the vector and the ids. */
export type Passage = {
  /** The document's title: its first "# " line. */
  document: string
  /** The "## " heading the passage sits under. */
  section: string
  /** The piece's number within its section, 0 first. Most sections have one piece. */
  position: number
  text: string
}

/** Splits one Markdown document into passages. The same text always gives the same passages. */
export function splitDocument(markdown: string): Passage[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n')
  let document = ''
  const sections: { name: string; lines: string[] }[] = [{ name: INTRO_SECTION, lines: [] }]
  for (const line of lines) {
    if (!document && /^# /.test(line)) {
      document = line.slice(2).trim()
    } else if (/^## /.test(line)) {
      sections.push({ name: line.slice(3).trim(), lines: [] })
    } else {
      sections[sections.length - 1].lines.push(line)
    }
  }
  const passages: Passage[] = []
  for (const section of sections) {
    // Paragraphs are joined with one space: a passage is prose, and the line breaks were only the
    // author's wrapping. An empty section (a heading with nothing under it) gives no passage.
    const text = section.lines.map((l) => l.trim()).filter(Boolean).join(' ')
    if (!text) continue
    for (const [position, piece] of cutBySize(text).entries()) {
      passages.push({ document, section: section.name, position, text: piece })
    }
  }
  return passages
}

/** The sentences of a text, each with its end mark. A sentence ends at . ! or ? followed by a space. */
export function sentences(text: string): string[] {
  return text.split(/(?<=[.!?])\s+/).filter(Boolean)
}

/**
 * Cuts a section's text into pieces of at most PASSAGE_CHARS characters at sentence ends, each
 * piece after the first starting with the end of the piece before it. A text that fits is one piece.
 */
export function cutBySize(text: string, max: number = PASSAGE_CHARS, overlap: number = OVERLAP_CHARS): string[] {
  if (text.length <= max) return [text]
  const pieces: string[] = []
  let current = ''
  for (const sentence of sentences(text)) {
    const next = current ? `${current} ${sentence}` : sentence
    if (next.length <= max || !current) {
      current = next
      continue
    }
    pieces.push(current)
    // The new piece begins with the tail of the one just finished: whole words, at most `overlap` long.
    current = `${tail(current, overlap)} ${sentence}`.trim()
  }
  if (current) pieces.push(current)
  return pieces
}

/** The last `max` characters of a text, cut forward to a word boundary so the overlap is whole words. */
function tail(text: string, max: number): string {
  if (text.length <= max) return text
  const cut = text.slice(text.length - max)
  const space = cut.indexOf(' ')
  return space === -1 ? cut : cut.slice(space + 1)
}
