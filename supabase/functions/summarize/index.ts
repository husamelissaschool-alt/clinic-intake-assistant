// NEW IN WEEK 2. This file did not exist in the baseline.
//
// Edge Function: POST /functions/v1/summarize
// The browser sends the form text. This function adds the instructions and the key, calls the
// model and returns the summary. The Gemini key never leaves the server.
//
// This is the only file that touches the platform (Deno, the request, the secrets, the nurse's
// session). The feature's own logic is in handler.ts, where the tests can reach it.
//
// Deploy with:   supabase functions deploy summarize
// Set the key:   supabase secrets set GEMINI_API_KEY=your_key
import { createSupabaseContext } from 'npm:@supabase/server'
import { generateText } from '../_shared/gemini.ts'
import { summarize } from './handler.ts'

// Lets a page on another address call this function from a browser.
// The browser sends a preflight OPTIONS request first; these headers answer it.
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
/** Builds a JSON response with the CORS headers on it. Every reply below goes through this. */
const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

// Deno.serve runs this function once per request.
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405)

  // Job 1: check the caller. Only a signed-in member of staff may use the assistant.
  // The browser's supabase.functions.invoke() attached the nurse's token; this line verifies it.
  // config.toml turns the platform's own token check off, so this line is what protects the key.
  const { error: notAllowed } = await createSupabaseContext(req, { auth: 'user' })
  if (notAllowed) return json({ error: 'Sign in to use the assistant.' }, 401)

  // The key is read from the function's secrets at run time. It is never written in this file.
  const apiKey = Deno.env.get('GEMINI_API_KEY')
  if (!apiKey) {
    console.error('GEMINI_API_KEY is not set for this project.')
    return json({ error: 'The assistant is not set up yet.' }, 500)
  }

  // A body that is not JSON becomes null, and handler.ts answers 400 for it.
  const payload = await req.json().catch(() => null)
  // Jobs 2 to 5 happen in handler.ts. The arrow function is where the key meets the adapter.
  const result = await summarize(payload, (system, input) => generateText({ apiKey, system, input }))
  return json(result.body, result.status)
})
