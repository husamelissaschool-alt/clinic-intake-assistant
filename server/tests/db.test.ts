// The database layer, on a database that lives in memory and disappears when the test ends.
// Run with:  npm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createPatient, getScanFile, listPatients, nextRecordNo, openDatabase, setScanFile } from '../db.ts'
import { checkNewPatient } from '../newPatient.ts'
import { SEED_PATIENTS } from '../seed.ts'

test('a fresh database holds the twelve sample patients with their visits, newest first', () => {
  const db = openDatabase(':memory:')
  const patients = listPatients(db)
  assert.equal(patients.length, 12)
  assert.equal(patients.length, SEED_PATIENTS.length)
  for (const p of patients) {
    assert.ok(p.intake_forms.length >= 1 && p.intake_forms.length <= 3, `${p.last_name} has ${p.intake_forms.length} visits`)
    assert.equal(p.intake_forms[0].visit_date, '2027-01-19', `${p.last_name}'s newest visit is today`)
    assert.ok(p.intake_forms[0].scan_file?.startsWith('fixtures/'), `${p.last_name}'s visit today has a scan`)
    for (let i = 1; i < p.intake_forms.length; i++) {
      assert.ok(p.intake_forms[i - 1].visit_date > p.intake_forms[i].visit_date, 'visits are newest first')
    }
  }
})

test('JSON columns come back as lists and 0/1 columns as booleans', () => {
  const db = openDatabase(':memory:')
  const tom = listPatients(db).find((p) => p.last_name === 'Whitfield')!
  const today = tom.intake_forms[0]
  assert.deepEqual(today.symptoms, ['Joint or muscle pain', 'Swelling', 'Recent fall or injury'])
  assert.equal(today.medications[0].name, 'Warfarin')
  assert.equal(today.allergies.length, 2)
  assert.equal(today.no_known_allergies, false)
  assert.equal(tom.interpreter_needed, false)
  assert.equal(tom.insurance?.plan, 'Senior Care HMO')
  const kevin = listPatients(db).find((p) => p.last_name === 'Doyle')!
  assert.equal(kevin.intake_forms[0].pain_score, null, 'a blank pain box is null, not 0')
})

test('the next record number follows the highest one', () => {
  const db = openDatabase(':memory:')
  assert.equal(nextRecordNo(db), '004-230')
})

test('a new patient is saved with today\'s form, gets the next record number, and can carry a scan', () => {
  const db = openDatabase(':memory:')
  const checked = checkNewPatient({
    patient: { first_name: 'Omar', last_name: 'Haddad', date_of_birth: '1990-07-11', sex: 'Male', phone: '555-0199' },
    form: { visit_date: '2027-01-19', arrived_at: '10:58', reason: 'Sore throat and fever for three days.', pain_score: '5', symptoms: ['Fever or chills', 'Ear pain or sore throat'] },
  })
  assert.ok(checked.ok)
  const created = createPatient(db, checked.value)
  assert.equal(created.record_no, '004-230')

  const patients = listPatients(db)
  assert.equal(patients.length, 13)
  const omar = patients.find((p) => p.id === created.id)!
  assert.equal(omar.intake_forms.length, 1)
  assert.equal(omar.intake_forms[0].id, created.formId)
  assert.equal(omar.intake_forms[0].pain_score, 5)
  assert.equal(omar.intake_forms[0].arrived_at, '10:58')
  assert.equal(omar.insurance, null)
  assert.equal(omar.intake_forms[0].scan_file, null)

  setScanFile(db, created.formId, `uploads/${created.formId}.jpg`)
  assert.equal(getScanFile(db, created.formId), `uploads/${created.formId}.jpg`)
  assert.equal(getScanFile(db, 99999), null)
})
