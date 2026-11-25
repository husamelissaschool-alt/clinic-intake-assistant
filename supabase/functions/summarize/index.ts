// Edge Function: POST /functions/v1/summarize
// The browser sends the form text. This function adds the instructions and the key, calls the
// model and returns the summary. The Gemini key never leaves the server.
import { createSupabaseContext } from 'npm:@supabase/server'
import { generateText } from '../_shared/gemini.ts'
import { summarize } from './handler.ts'

// Lets a page on another address call this function from a browser.
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405)

  // Job 1: check the caller. Only a signed-in member of staff may use the assistant.
  const { error: notAllowed } = await createSupabaseContext(req, { auth: 'user' })
  if (notAllowed) return json({ error: 'Sign in to use the assistant.' }, 401)

  // The key is read from the function's secrets at run time. It is never written in this file.
  const apiKey = Deno.env.get('GEMINI_API_KEY')
  if (!apiKey) {
    console.error('GEMINI_API_KEY is not set for this project.')
    return json({ error: 'The assistant is not set up yet.' }, 500)
  }

  const payload = await req.json().catch(() => null)
  const result = await summarize(payload, (system, input) => generateText({ apiKey, system, input }))
  return json(result.body, result.status)
})
