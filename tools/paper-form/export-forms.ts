// Writes the data that make-scans.ps1 draws onto the paper form: today's visit of each sample
// patient from server/seed.ts, plus the walk-ins from walk-ins.json, as one JSON file. Each entry
// also says how that patient "writes": the font that stands in for their handwriting, the pen
// colour, how crooked the page went through the scanner, and any deliberate imperfection.
//
// Run with:  node tools/paper-form/export-forms.ts <output.json>
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CLINIC_DAY } from '../../src/lib/clinic.ts'
import { SEED_PATIENTS } from '../../server/seed.ts'

const here = dirname(fileURLToPath(import.meta.url))
const out = process.argv[2]
if (!out) {
  console.error('Say where to write the JSON: node tools/paper-form/export-forms.ts <output.json>')
  process.exit(1)
}

/** How each sample patient writes, by record number. `cut` crops the page bottom; `strike` is a crossed-out word. */
const STYLES: Record<string, { font: string; pen: string; rotation: number; size?: number; cut?: number; strike?: { field: string; wrong: string } }> = {
  '004-218': { font: 'Segoe Script', pen: '#1b1b2f', rotation: 0.7 },
  '004-219': { font: 'Ink Free', pen: '#14213d', rotation: -0.4 },
  '004-220': { font: 'Bradley Hand ITC', pen: '#1b1b2f', rotation: 1.1, size: 24, strike: { field: 'started', wrong: 'Saturday' } },
  '004-221': { font: 'Segoe Print', pen: '#1f2a6e', rotation: -0.8 },
  '004-222': { font: 'Segoe Script', pen: '#14213d', rotation: 0.3 },
  '004-223': { font: 'Ink Free', pen: '#1b1b2f', rotation: -1.2, cut: 58 },
  '004-224': { font: 'Freestyle Script', pen: '#1f2a6e', rotation: 0.5, size: 27 },
  '004-225': { font: 'Segoe Print', pen: '#14213d', rotation: -0.5 },
  '004-226': { font: 'Bradley Hand ITC', pen: '#1b1b2f', rotation: 0.9, size: 23 },
  '004-227': { font: 'Segoe Script', pen: '#1f2a6e', rotation: -0.9 },
  '004-228': { font: 'Ink Free', pen: '#1b1b2f', rotation: 1.4, size: 26 },
  '004-229': { font: 'Segoe Print', pen: '#14213d', rotation: 0.6 },
}

const fixtures = SEED_PATIENTS.map(({ intake_forms, ...patient }) => {
  const today = intake_forms.find((f) => f.visit_date === CLINIC_DAY)!
  const style = STYLES[patient.record_no]
  const form = { ...today }
  // The crossed-out word: the scan shows the wrong word struck through, the right one after it.
  if (style.strike) {
    const key = style.strike.field as 'started'
    form[key] = `~~${style.strike.wrong}~~ ${form[key]}`
  }
  return {
    file: today.scan_file!.replace('fixtures/', ''),
    font: style.font, pen: style.pen, rotation: style.rotation, size: style.size ?? 22, cut: style.cut ?? 0,
    nurse: true, // the nurse's section is filled in: these forms were handled at the desk
    record_no: patient.record_no,
    patient,
    form,
  }
})

const walkIns = (JSON.parse(readFileSync(join(here, 'walk-ins.json'), 'utf8')) as Record<string, unknown>[]).map((w) => ({
  size: 22, cut: 0, record_no: '', ...w,
}))

writeFileSync(out, JSON.stringify([...fixtures, ...walkIns], null, 1))
console.log(`Wrote ${fixtures.length} fixtures and ${walkIns.length} walk-ins to ${out}`)
