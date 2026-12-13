// NEW IN WEEK 7. This file did not exist before.
//
// What our code does with a scan reading before the nurse sees it. The schema already holds the
// answer to its shape; these checks ask the next question: can each value go in its box? A value
// that cannot is taken out, the box is left empty, and a mark says what the paper says, so the
// nurse fills in that box and knows why.
//
// What the checks cannot tell: whether a value that fits is the value on the paper. A misread name
// is still a name and a birth date with one wrong digit is still a date. The model does
// not know either: asked which fields it was unsure of, it listed none on forms where it had made
// mistakes. Only the nurse, with the scan beside the form, can tell.
// Plain functions, no Express, no database, no model.
import { LANGUAGE_OPTIONS, SEVERITY_OPTIONS } from '../src/lib/formLists.ts'
import { CLINIC_DAY } from '../src/lib/clinic.ts'
import type { ScanMark, ScanReading } from '../src/lib/types.ts'
import { READ_SCAN_SCHEMA } from './readScanSchema.ts'

/** The first check. Returns the reading when the text is JSON with every field of the schema, each of its type; otherwise null. */
export function parseReading(text: string): ScanReading | null {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return null
  }
  if (typeof value !== 'object' || value === null) return null
  const record = value as Record<string, unknown>
  const fits = Object.entries(READ_SCAN_SCHEMA.properties).every(([name, field]) => hasType(record[name], field))
  return fits ? (value as ScanReading) : null
}

type Field = { type: string | string[]; enum?: string[]; items?: object; properties?: Record<string, object> }

/** Whether one value has the type its schema field asks for, choices included. */
function hasType(value: unknown, field: object): boolean {
  const { type, enum: choices, items, properties } = field as Field
  if (Array.isArray(type)) return type.some((t) => hasType(value, { ...field, type: t }))
  if (type === 'null') return value === null
  if (type === 'integer') return Number.isInteger(value)
  if (type === 'boolean') return typeof value === 'boolean'
  if (type === 'array') return Array.isArray(value) && value.every((v) => hasType(v, items!))
  if (type === 'object') return typeof value === 'object' && value !== null && Object.entries(properties!).every(([k, f]) => hasType((value as Record<string, unknown>)[k], f))
  return typeof value === 'string' && (!choices || choices.includes(value))
}

/**
 * The other checks, on the values. Returns a reading in which every value can go in its box, and
 * one mark for each box a person has to look at. The reading passed in is not changed.
 */
export function checkReading(asRead: ScanReading): { reading: ScanReading; marks: ScanMark[] } {
  const r: ScanReading = { ...asRead }
  const marks: ScanMark[] = []
  const mark = (field: string, message: string) => marks.push({ field, message })

  // The middle initial is one letter; a period after it is not part of it.
  r.middle_initial = r.middle_initial.replace(/\.$/, '').trim()
  if (r.middle_initial.length > 1) {
    mark('middle_initial', `The paper says "${r.middle_initial}". Type one letter.`)
    r.middle_initial = ''
  }

  // The birth date. The model copies it as the paper has it, month / day / year, and code turns it
  // into the form's YYYY-MM-DD. Asked to turn it round itself, the model read July 11 as November 7
  // on some runs, and that is a date no check can catch. It must be a real day, and not after today.
  const born = toDate(r.date_of_birth)
  if (r.date_of_birth && !born) {
    mark('date_of_birth', `The date was read as "${r.date_of_birth}". Type it from the paper.`)
  } else if (born > CLINIC_DAY) {
    mark('date_of_birth', `The date was read as "${r.date_of_birth}", which is in the future. Type it from the paper.`)
  }
  r.date_of_birth = born > CLINIC_DAY ? '' : born

  // The language is handwriting on the paper and a list on the screen.
  const language = choose(r.language, LANGUAGE_OPTIONS)
  if (r.language && !language) mark('language', `The paper says "${r.language}". Choose one.`)
  r.language = language

  // The pain score is circled, 0 to 10.
  if (r.pain_score !== null && (r.pain_score < 0 || r.pain_score > 10)) {
    mark('pain_score', `The score was read as ${r.pain_score}. Choose 0 to 10.`)
    r.pain_score = null
  }

  // How bad an allergy is: handwriting on the paper, three choices on the screen. The word is
  // never completed here. "Mil" is most likely Mild, and "most likely" is not for code to decide.
  r.allergies = r.allergies.map((a, i) => {
    const severity = choose(a.severity, SEVERITY_OPTIONS)
    if (a.severity && !severity) mark(`allergies.${i}.severity`, `The paper says "${a.severity}". Choose one.`)
    return { ...a, severity }
  })

  // A "none" box ticked above a list that is not empty. The list stays, the box is cleared, and the nurse decides.
  if (r.no_insurance && r.insurance_company) {
    mark('no_insurance', 'The paper has "None" ticked and an insurance company written. Ask the patient.')
    r.no_insurance = false
  }
  if (r.no_medications && r.medications.length > 0) {
    mark('no_medications', 'The paper has this box ticked and medications listed below it. Ask the patient.')
    r.no_medications = false
  }
  if (r.no_known_allergies && r.allergies.length > 0) {
    mark('no_known_allergies', 'The paper has this box ticked and allergies listed below it. Ask the patient.')
    r.no_known_allergies = false
  }

  // The signing time. The schema asks for 24-hour time, and some answers still copy "10:58 am" from
  // the paper. Both say the same thing, so code rewrites it; anything else is left to the nurse.
  const time = toClock(r.signed_at)
  if (r.signed_at && !time) mark('signed_at', `The time was read as "${r.signed_at}". Type it from the paper.`)
  r.signed_at = time
  return { reading: r, marks }
}

/** The choice that is the same word as `written`, whatever its capitals. Otherwise ''. */
function choose(written: string, options: string[]): string {
  return options.find((o) => o.toLowerCase() === written.trim().toLowerCase()) ?? ''
}

/** "10:58", "10:58 am" or "1:05 PM" as 24-hour HH:MM. Otherwise ''. */
function toClock(written: string): string {
  const [, h = '', m = '', half = ''] = /^(\d{1,2}):([0-5]\d)\s*([ap]m)?$/i.exec(written.trim()) ?? []
  if (!h || Number(h) > (half ? 12 : 23) || (half && Number(h) === 0)) return ''
  const hour = half ? (Number(h) % 12) + (half.toLowerCase() === 'pm' ? 12 : 0) : Number(h)
  return `${String(hour).padStart(2, '0')}:${m}`
}

/** "7 / 11 / 1990", month first as the paper form asks, as 1990-07-11. Otherwise ''. February 30 is written correctly and is not a day. */
function toDate(written: string): string {
  const [, month = '', day = '', year = ''] = /^(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{4})$/.exec(written.trim()) ?? []
  const value = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : ''
}
