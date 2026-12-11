// NEW IN WEEK 6. This file did not exist before.
//
// Run with:  npm test
// The splitter: one passage per section, each with its document's title and its section's name,
// and the two real documents giving one passage for every heading.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { DOCUMENTS_FOLDER, readDocuments, splitDocument } from '../passages.ts'

const DOC = `# Test document\n\nAn invented teaching document. Not medical guidance.\n\nSome introduction.\n\n## First section\n\nOne sentence here.\nAnother sentence here.\n\n## Empty section\n\n## Second section\n\nOnly one sentence.\n`

// Rule: every passage carries its document's title and its section's name; the text before the
// first heading is not a passage; a heading with nothing under it gives none; lines are joined.
test('one passage per section, named by document and section, intro and empty sections left out', () => {
  const passages = splitDocument(DOC)
  assert.deepEqual(passages, [
    { document: 'Test document', section: 'First section', text: 'One sentence here. Another sentence here.' },
    { document: 'Test document', section: 'Second section', text: 'Only one sentence.' },
  ])
  assert.deepEqual(splitDocument(DOC), passages, 'the same text gives the same passages')
})

// Rule: the two clinic documents split into one passage per "## " heading, every one named and
// short enough to send a few at a time, and every document opens with the caveat line.
test('the two clinic documents give one passage per heading', () => {
  const files = readdirSync(DOCUMENTS_FOLDER).filter((f) => f.endsWith('.md'))
  assert.equal(files.length, 2)
  let headings = 0
  for (const file of files) {
    const markdown = readFileSync(join(DOCUMENTS_FOLDER, file), 'utf8')
    assert.match(markdown, /^An invented teaching document/m, `${file} opens with the caveat`)
    headings += (markdown.match(/^## /gm) ?? []).length
  }
  const passages = readDocuments()
  assert.equal(passages.length, headings)
  for (const p of passages) {
    assert.ok(p.document && p.section && p.text, `${p.section} is named and has text`)
    assert.ok(p.text.length <= 1000, `${p.section} is short (${p.text.length} characters)`)
  }
  assert.ok(passages.length >= 20 && passages.length <= 40, `${passages.length} passages`)
})
