// NEW IN WEEK 6. This file did not exist before.
//
// Run with:  npm test
// The splitter: a document becomes passages that each keep the document's and the section's name,
// stay within the size, and overlap so that no sentence is lost at a cut. Each test is headed by
// the rule it protects.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { DOCUMENTS_FOLDER, OVERLAP_CHARS, PASSAGE_CHARS, splitDocument } from '../passages.ts'

const SHORT = `# Test document

An invented teaching document. Not medical guidance.

## First section

One sentence here. Another sentence here.

## Second section

Only one sentence.
`

// Rule: a document is split at its headings first, so every passage carries the document's title
// and its section's name. The text before the first heading is a passage of its own.
test('every passage carries the document title and the section name', () => {
  const passages = splitDocument(SHORT)
  assert.deepEqual(passages.map((p) => [p.document, p.section, p.position]), [
    ['Test document', 'About this document', 0],
    ['Test document', 'First section', 0],
    ['Test document', 'Second section', 0],
  ])
  assert.equal(passages[1].text, 'One sentence here. Another sentence here.')
  assert.equal(passages[2].text, 'Only one sentence.')
})

// Rule: the same text gives the same passages every time. The index relies on that to know which
// passages changed and which did not.
test('the splitter is deterministic', () => {
  const once = splitDocument(SHORT)
  const twice = splitDocument(SHORT)
  assert.deepEqual(once, twice)
})

// Rule: a section longer than PASSAGE_CHARS is cut at sentence ends into pieces within the size,
// numbered in order, and each piece after the first starts with the end of the piece before it.
test('a long section is cut into pieces within the size, with an overlap', () => {
  const sentences = Array.from({ length: 60 }, (_, i) => `Sentence number ${i + 1} says something about the desk.`)
  const long = `# Long\n\n## Big section\n\n${sentences.join(' ')}\n`
  const pieces = splitDocument(long)
  assert.ok(pieces.length > 1, 'a 3,000-character section must be cut')
  for (const [i, piece] of pieces.entries()) {
    assert.equal(piece.section, 'Big section')
    assert.equal(piece.position, i)
    assert.ok(piece.text.length <= PASSAGE_CHARS, `piece ${i} is ${piece.text.length} characters`)
  }
  for (let i = 1; i < pieces.length; i++) {
    // The overlap is whole words from the end of the piece before, about OVERLAP_CHARS long.
    const start = pieces[i].text.slice(0, pieces[i].text.indexOf(' Sentence number', 1))
    assert.ok(start.length > 0 && start.length <= OVERLAP_CHARS, `piece ${i} starts with an overlap of ${start.length} characters`)
    assert.ok(pieces[i - 1].text.endsWith(start), `piece ${i} begins with the end of piece ${i - 1}`)
  }
  // Every sentence is in at least one piece.
  const all = pieces.map((p) => p.text).join(' ')
  for (const s of sentences) assert.ok(all.includes(s))
})

// Rule: the two clinic documents in the repository split cleanly: a title each, every heading a
// section, no empty passage, and a few dozen passages in all.
test('the clinic documents split into named passages', () => {
  const files = readdirSync(DOCUMENTS_FOLDER).filter((f) => f.endsWith('.md'))
  assert.equal(files.length, 2)
  let total = 0
  for (const file of files) {
    const markdown = readFileSync(join(DOCUMENTS_FOLDER, file), 'utf8')
    const passages = splitDocument(markdown)
    const headings = [...markdown.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim())
    const sections = new Set(passages.map((p) => p.section))
    for (const h of headings) assert.ok(sections.has(h), `${file}: no passage for "${h}"`)
    for (const p of passages) {
      assert.ok(p.document.length > 0 && p.section.length > 0 && p.text.trim().length > 0)
      assert.ok(p.text.length <= PASSAGE_CHARS)
    }
    assert.match(markdown, /^An invented teaching document/m)
    total += passages.length
  }
  assert.ok(total >= 20 && total <= 80, `${total} passages in all`)
})
