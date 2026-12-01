// NEW IN WEEK 2. This file did not exist in the baseline.
//
// The adapter: the one file that knows which provider and which model the app uses.
// If the model is renamed or retired, this is the only place to change. The rest of the server
// only knows "give me text for these instructions and this input", which is what generateText does.
//
// This file runs on the server. It is never sent to a browser, and neither is the key it is given.

/**
 * The default model. A small, fast model is enough for three lines of plain text.
 * Models get retired, so the name in use can be changed in Settings (settings.ts) without
 * touching this file. This constant is the floor: what a fresh copy of the project uses.
 */
export const MODEL = 'gemini-3.5-flash-lite'
/** Google's Interactions API. One POST per summary. */
const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions'

/** What the adapter returns: the text, plus the token counts the provider reported. */
export type Generated = {
  text: string
  usage: { inputTokens: number; outputTokens: number; totalTokens: number }
}

/** Thrown when the provider does not give a usable answer. `status` is the HTTP status it returned. */
export class ProviderError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** The parts of the provider's reply that the adapter reads. Everything else is ignored. */
type InteractionResponse = {
  steps?: { type: string; content?: { type: string; text?: string }[] }[]
  usage?: { total_input_tokens?: number; total_output_tokens?: number; total_tokens?: number }
}

type Options = {
  apiKey: string // read from the settings file or the environment by index.ts; never written in code
  model?: string // the model name to call; the default above when not given
  system: string // the instructions: who the model is and what shape the answer takes
  input: string // the text to work on: here, one intake form
  maxOutputTokens?: number // a ceiling on the answer's length, and so on its cost
  fetchFn?: typeof fetch // replaced by a fake in the tests, so they need no key and no network
}

/** Sends one request to the model and returns its text. Throws ProviderError on any failure. */
export async function generateText(opts: Options): Promise<Generated> {
  const response = await (opts.fetchFn ?? fetch)(ENDPOINT, {
    method: 'POST',
    // The key travels in a header, never in the URL, so it does not end up in address logs.
    headers: { 'x-goog-api-key': opts.apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: opts.model ?? MODEL,
      system_instruction: opts.system,
      input: opts.input,
      generation_config: { max_output_tokens: opts.maxOutputTokens ?? 1000 },
      store: false, // do not keep this exchange on Google's side for later turns
    }),
  })
  // A non-2xx status (bad key, quota, outage) becomes one error type the handler knows how to map.
  if (!response.ok) throw new ProviderError(response.status, `The model answered with status ${response.status}.`)

  const data = (await response.json()) as InteractionResponse
  // The answer is not at a fixed position: a "thought" step can come first.
  // Find the model_output step and join its text parts.
  const step = (data.steps ?? []).find((s) => s.type === 'model_output')
  const text = (step?.content ?? [])
    .filter((c) => c.type === 'text')
    .map((c) => c.text ?? '')
    .join('')
    .trim()
  if (!text) throw new ProviderError(502, 'The model returned no text.')

  return {
    text,
    usage: {
      // Missing counts become 0 rather than undefined, so the card can always print numbers.
      inputTokens: data.usage?.total_input_tokens ?? 0,
      outputTokens: data.usage?.total_output_tokens ?? 0,
      totalTokens: data.usage?.total_tokens ?? 0,
    },
  }
}
