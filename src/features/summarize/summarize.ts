import { supabase } from '../../lib/supabase'
import type { Patient } from '../../lib/types'
import { formText } from './formText'

export type Summary = {
  text: string
  usage: { inputTokens: number; outputTokens: number; totalTokens: number }
  seconds: number
}

/**
 * Asks the backend for a summary of one intake form.
 * Notice what is NOT here: no model name, no instructions and no API key.
 * The page sends the form text to our own Edge Function, and the function does the rest.
 */
export async function requestSummary(patient: Patient): Promise<Summary> {
  if (!supabase) {
    throw new Error('Sample mode: connect the app to your Supabase project to use the assistant. Week 3 walks through it.')
  }
  const started = performance.now()
  const { data, error } = await supabase.functions.invoke('summarize', { body: { formText: formText(patient) } })
  if (error) {
    // The function sends a short, safe message for each failure. Show it if we can read it.
    let message = 'The assistant could not be reached. Try again in a moment.'
    try {
      const body = await (error as { context?: Response }).context?.json()
      if (typeof body?.error === 'string') message = body.error
    } catch {
      // keep the general message
    }
    throw new Error(message)
  }
  return { text: data.summary, usage: data.usage, seconds: (performance.now() - started) / 1000 }
}
