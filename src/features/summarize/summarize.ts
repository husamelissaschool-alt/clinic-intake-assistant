// NEW IN WEEK 2. This file did not exist in the baseline.
//
// The browser side of the Summarize feature: one function that asks our own backend for a
// summary. It is deliberately small. Everything that costs money or needs a secret lives in
// the Edge Function (supabase/functions/summarize), not here.
import { supabase } from '../../lib/supabase'
import type { Patient } from '../../lib/types'
import { formText } from './formText'

/** What the page gets back: the summary text plus the numbers the footer of the card shows. */
export type Summary = {
  text: string
  /** Token counts as the model reported them. Tokens are what the provider bills for. */
  usage: { inputTokens: number; outputTokens: number; totalTokens: number }
  /** Round trip from click to answer, measured in the browser. */
  seconds: number
}

/**
 * Asks the backend for a summary of one intake form.
 * Notice what is NOT here: no model name, no instructions and no API key.
 * The page sends the form text to our own Edge Function, and the function does the rest.
 */
export async function requestSummary(patient: Patient): Promise<Summary> {
  // Sample mode: there is no Supabase project, so there is no function to call.
  if (!supabase) {
    throw new Error('Sample mode: connect the app to your Supabase project to use the assistant. Week 3 walks through it.')
  }
  const started = performance.now()
  // invoke() sends a POST to /functions/v1/summarize with the nurse's sign-in token attached,
  // which is how the function knows who is asking. The body is only the form text.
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
