// The adapter: the one file that knows which provider and which model the app uses.
// If the model is renamed or retired, this is the only place to change.

export const MODEL = 'gemini-3.5-flash-lite'
const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions'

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

type Options = {
  apiKey: string
  system: string
  input: string
  maxOutputTokens?: number
  fetchFn?: typeof fetch // replaced by a fake in the tests, so they need no key and no network
}

export async function generateText(opts: Options): Promise<Generated> {
  const response = await (opts.fetchFn ?? fetch)(ENDPOINT, {
    method: 'POST',
    headers: { 'x-goog-api-key': opts.apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: MODEL,
      system_instruction: opts.system,
      input: opts.input,
      generation_config: { max_output_tokens: opts.maxOutputTokens ?? 1000 },
      store: false, // do not keep this exchange on Google's side for later turns
    }),
  })
  if (!response.ok) throw new ProviderError(response.status, `The model answered with status ${response.status}.`)

  const data = await response.json()
  // The answer is not at a fixed position: a "thought" step can come first.
  const step = (data.steps ?? []).find((s: { type: string }) => s.type === 'model_output')
  const text = (step?.content ?? [])
    .filter((c: { type: string }) => c.type === 'text')
    .map((c: { text: string }) => c.text)
    .join('')
    .trim()
  if (!text) throw new ProviderError(502, 'The model returned no text.')

  return {
    text,
    usage: {
      inputTokens: data.usage?.total_input_tokens ?? 0,
      outputTokens: data.usage?.total_output_tokens ?? 0,
      totalTokens: data.usage?.total_tokens ?? 0,
    },
  }
}
