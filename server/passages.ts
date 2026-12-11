// NEW IN WEEK 6. This file did not exist before.
//
// How a clinic document becomes passages: one passage per section. A document is split at its
// "## " headings, and each section becomes one passage that keeps the document's title and the
// section's heading, so an alert can name its source and a person can open it. The text before
// the first heading (the caveat line and the introduction) is not a passage: it holds no rule.
//
// That is the whole splitter. The two documents' sections are short (the longest is about 150
// tokens), so nothing is cut further. A long document would need its sections cut into pieces at
// sentence ends; that is a lecture line, not code this app needs.
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Where the clinic's documents live. The index script reads every .md file in this folder. */
export const DOCUMENTS_FOLDER = join(dirname(fileURLToPath(import.meta.url)), 'documents', 'clinic')

/** One passage: one section of one document. The index adds the vector. */
export type Passage = {
  /** The document's title: its first "# " line. */
  document: string
  /** The "## " heading the passage is. */
  section: string
  text: string
}

/** Splits one Markdown document into its sections. The same text always gives the same passages. */
export function splitDocument(markdown: string): Passage[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n')
  let document = ''
  const sections: { name: string; lines: string[] }[] = []
  for (const line of lines) {
    if (!document && /^# /.test(line)) document = line.slice(2).trim()
    else if (/^## /.test(line)) sections.push({ name: line.slice(3).trim(), lines: [] })
    else if (sections.length > 0) sections[sections.length - 1].lines.push(line)
  }
  // Paragraphs are joined with one space: a passage is prose, and the line breaks were only the
  // author's wrapping. A heading with nothing under it gives no passage.
  return sections
    .map((s) => ({ document, section: s.name, text: s.lines.map((l) => l.trim()).filter(Boolean).join(' ') }))
    .filter((p) => p.text)
}

/** Every passage of every document in the folder, in file order. */
export function readDocuments(folder: string = DOCUMENTS_FOLDER): Passage[] {
  const files = readdirSync(folder).filter((f) => f.endsWith('.md')).sort()
  return files.flatMap((file) => splitDocument(readFileSync(join(folder, file), 'utf8')))
}
