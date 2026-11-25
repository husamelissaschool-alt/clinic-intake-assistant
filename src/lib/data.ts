import { SAMPLE_ROWS } from '../data/sample'
import { toPatients } from './format'
import { supabase } from './supabase'
import type { Patient, PatientRow } from './types'

/** Loads today's patients: from your Supabase project when connected, otherwise from the sample data. */
export async function loadPatients(): Promise<Patient[]> {
  if (!supabase) return toPatients(SAMPLE_ROWS)
  const { data, error } = await supabase.from('patients').select('*, intake_forms(*)')
  if (error) throw new Error('Could not load the patients. Check that the sample data is loaded and that you are signed in.')
  return toPatients(data as PatientRow[])
}
