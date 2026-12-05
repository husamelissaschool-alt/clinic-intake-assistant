// Checking what the page sends when a nurse saves a new patient.
// Run with:  npm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkNewPatient } from '../newPatient.ts'
import { saveUpload, scanContentType, scanPath } from '../scans.ts'

const good = {
  patient: { first_name: 'Linda', middle_initial: 'm', last_name: 'Park', date_of_birth: '1974-09-26', sex: 'Female' },
  form: { visit_date: '2027-01-19', arrived_at: '11:05', reason: 'Dizzy when I stand up.' },
}

test('a complete request is accepted and every missing field is filled with its blank', () => {
  const checked = checkNewPatient(good)
  assert.ok(checked.ok)
  const { patient, form, scan } = checked.value
  assert.equal(patient.middle_initial, 'M', 'the initial is one capital letter')
  assert.equal(patient.language, 'English')
  assert.equal(patient.insurance, null, 'no insurance given means none')
  assert.deepEqual(patient.address, { street: '', city: '', state: '', zip: '' })
  assert.equal(form.pain_score, null)
  assert.deepEqual(form.symptoms, [])
  assert.equal(form.signed_by, 'Patient')
  assert.equal(scan, null)
})

test('the few required fields are required, with a sentence that names each one', () => {
  const cases: [unknown, RegExp][] = [
    [{}, /patient and a form/],
    [{ ...good, patient: { ...good.patient, first_name: ' ' } }, /first and a last name/],
    [{ ...good, patient: { ...good.patient, date_of_birth: '9/26/1974' } }, /date of birth/],
    [{ ...good, patient: { ...good.patient, sex: '' } }, /sex/],
    [{ ...good, form: { ...good.form, reason: '' } }, /reason/],
    [{ ...good, form: { ...good.form, arrived_at: '11' } }, /arrival time/],
    [{ ...good, form: { ...good.form, pain_score: 11 } }, /0 to 10/],
    [{ ...good, scan: { name: 'x.gif', type: 'image/gif', data: 'AAAA' } }, /JPEG, PNG or WebP/],
  ]
  for (const [body, message] of cases) {
    const checked = checkNewPatient(body)
    assert.ok(!checked.ok, `should be refused: ${JSON.stringify(body).slice(0, 80)}`)
    assert.match(checked.error, message)
  }
})

test('lists keep only well-formed lines and empty lines are dropped', () => {
  const checked = checkNewPatient({
    ...good,
    form: {
      ...good.form,
      medications: [{ name: 'Hydrochlorothiazide', dose: '25 mg', frequency: 'Once a day' }, { name: '' }, 'junk'],
      allergies: [{ name: 'Latex', reaction: 'Rash', severity: 'Mild' }],
      symptoms: ['Dizziness or fainting', 7, ''],
      no_known_allergies: 'yes',
    },
  })
  assert.ok(checked.ok)
  assert.equal(checked.value.form.medications.length, 1)
  assert.equal(checked.value.form.medications[0].last_taken, '')
  assert.deepEqual(checked.value.form.symptoms, ['Dizziness or fainting'])
  assert.equal(checked.value.form.no_known_allergies, false, 'only a real true counts')
})

test('scan names resolve to the two folders and nothing else', () => {
  assert.match(scanPath('fixtures/004-218-2027-01-19.jpg'), /scans[\\/]fixtures[\\/]004-218-2027-01-19\.jpg$/)
  assert.match(scanPath('uploads/13.pdf'), /data[\\/]scans[\\/]uploads[\\/]13\.pdf$/)
  assert.throws(() => scanPath('../secrets/x.jpg'))
  assert.equal(scanContentType('uploads/13.pdf'), 'application/pdf')
  assert.equal(scanContentType('fixtures/a.jpg'), 'image/jpeg')
  assert.throws(() => saveUpload(1, 'image/gif', 'AAAA'), /Not a kind of scan/)
  assert.throws(() => saveUpload(1, 'image/png', ''), /empty/)
})
