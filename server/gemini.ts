// NEW IN WEEK 2. This file did not exist in the baseline.
//
// The adapter: the one file that knows which provider and which model the app uses.
// If the model is renamed or retired, this is the only place to change. The rest of the server
// only knows "give me text for these instructions and this input", which is what generateText does.
//
// This file runs on the server. It is never sent to a browser, and neither is the key it is given.
//
// Week 3 adds a time limit on each call and turns a dropped connection into a ProviderError, so
// that "the provider did not answer" is one case the rest of the server can handle. Every Week 3
// change in this file sits between a "Week 3" and an "end Week 3" marker.
//
// Week 4 adds the two request fields that prompt engineering needs: a thinking level, and a JSON
// schema the answer must fit (Google calls it the response format). It also reads the thinking
// tokens the provider reports. Every Week 4 change sits between "Week 4" and "end Week 4" markers.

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
  usage: {
    inputTokens: number
    /** The answer's tokens. Week 4: the thinking tokens are added in here, because they are billed as output. */
    outputTokens: number
    totalTokens: number
    // ── Week 4 ─────────────────────────────────────────────────────────────────────────────────
    /** How many of the output tokens were thinking. 0 for a model that did not think. */
    thoughtTokens?: number
    // ── end Week 4 ─────────────────────────────────────────────────────────────────────────────
  }
}

// ── Week 4 ─────────────────────────────────────────────────────────────────────────────────────
/**
 * How much the model may think before it answers. The names are Google's. This model's default is
 * minimal; "medium" and "high" buy more connected reasoning for more tokens and more seconds.
 */
export type ThinkingLevel = 'minimal' | 'low' | 'medium' | 'high'
// ── end Week 4 ─────────────────────────────────────────────────────────────────────────────────

/**
 * Thrown when the provider does not give a usable answer. `status` is the HTTP status it returned.
 * Week 3 adds two statuses of our own: 504 when our time limit ran out, and 0 when the request
 * never reached the provider at all (no network, a refused connection).
 */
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
  usage?: { total_input_tokens?: number; total_output_tokens?: number; total_tokens?: number; total_thought_tokens?: number }
  // ── Week 4 ───────────────────────────────────────────────────────────────────────────────────
  /** "incomplete" when the output cap cut the answer off. A cut-off answer is never shown. */
  status?: string
  // ── end Week 4 ───────────────────────────────────────────────────────────────────────────────
}

type Options = {
  apiKey: string // read from the settings file or the environment by index.ts; never written in code
  model?: string // the model name to call; the default above when not given
  system: string // the instructions: who the model is and what shape the answer takes
  input: string // the text to work on: here, one intake form
  maxOutputTokens?: number // a ceiling on the answer's length, and so on its cost
  // ── Week 3 ───────────────────────────────────────────────────────────────────────────────────
  timeoutMs?: number // how long this one attempt may take; the feature decides, see summarize.ts
  // ── end Week 3 ───────────────────────────────────────────────────────────────────────────────
  // ── Week 4 ───────────────────────────────────────────────────────────────────────────────────
  thinkingLevel?: ThinkingLevel // how much the model thinks first; left out, the model uses its default
  responseSchema?: object // a JSON schema the answer must fit; left out, the answer is plain text
  // ── end Week 4 ───────────────────────────────────────────────────────────────────────────────
  fetchFn?: typeof fetch // replaced by a fake in the tests, so they need no key and no network
}

/** Sends one request to the model and returns its text. Throws ProviderError on any failure. */
export async function generateText(opts: Options): Promise<Generated> {
  // ── Week 3 ───────────────────────────────────────────────────────────────────────────────────
  // Without a time limit a call that never answers would hold the nurse's screen forever. The
  // signal cancels the request when the limit passes, and the catch below turns that into a 504.
  const timeoutMs = opts.timeoutMs ?? 10_000
  let response: Response
  let data: InteractionResponse
  try {
    response = await (opts.fetchFn ?? fetch)(ENDPOINT, {
      method: 'POST',
      // The key travels in a header, never in the URL, so it does not end up in address logs.
      headers: { 'x-goog-api-key': opts.apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: opts.model ?? MODEL,
        system_instruction: opts.system,
        input: opts.input,
        generation_config: {
          // Week 4: this cap counts the thinking tokens too, so a feature that asks for more
          // thinking must leave room for it (see urgencyVersions.ts).
          max_output_tokens: opts.maxOutputTokens ?? 1000,
          // ── Week 4 ───────────────────────────────────────────────────────────────────────────
          ...(opts.thinkingLevel && { thinking_level: opts.thinkingLevel }),
          // ── end Week 4 ───────────────────────────────────────────────────────────────────────
        },
        // ── Week 4 ─────────────────────────────────────────────────────────────────────────────
        // The shape of the answer, sent as a schema. The provider then holds the model to it: the
        // answer parses, the required fields are there, an enum field holds one of its values.
        ...(opts.responseSchema && {
          response_format: { type: 'text', mime_type: 'application/json', schema: opts.responseSchema },
        }),
        // ── end Week 4 ─────────────────────────────────────────────────────────────────────────
        store: false, // do not keep this exchange on Google's side for later turns
      }),
      signal: AbortSignal.timeout(timeoutMs),
    })
    // A non-2xx status (bad key, quota, outage) becomes one error type the handler knows how to map.
    if (!response.ok) throw new ProviderError(response.status, `The model answered with status ${response.status}.`)
    data = (await response.json()) as InteractionResponse
  } catch (error) {
    if (error instanceof ProviderError) throw error
    // The time limit passed: our own 504, "whoever decided the limit, the answer did not come".
    if (error instanceof Error && error.name === 'TimeoutError') {
      throw new ProviderError(504, `The call took longer than ${timeoutMs / 1000} seconds.`)
    }
    // fetch itself failed: no network, a refused connection, a bad reply. Status 0: nothing answered.
    throw new ProviderError(0, `The request did not reach the provider: ${error instanceof Error ? error.message : String(error)}`)
  }
  // ── end Week 3 ───────────────────────────────────────────────────────────────────────────────

  // The answer is not at a fixed position: a "thought" step can come first.
  // Find the model_output step and join its text parts.
  const step = (data.steps ?? []).find((s) => s.type === 'model_output')
  const text = (step?.content ?? [])
    .filter((c) => c.type === 'text')
    .map((c) => c.text ?? '')
    .join('')
    .trim()
  if (!text) throw new ProviderError(502, 'The model returned no text.')
  // ── Week 4 ───────────────────────────────────────────────────────────────────────────────────
  // The output cap was reached before the model finished. Half an answer is worse than none,
  // especially half a JSON object, so it is treated as no answer. Not retried: it would be cut again.
  if (data.status === 'incomplete') throw new ProviderError(502, 'The answer was cut off by the output cap.')
  // ── end Week 4 ───────────────────────────────────────────────────────────────────────────────

  // Missing counts become 0 rather than undefined, so the card can always print numbers.
  const thoughtTokens = data.usage?.total_thought_tokens ?? 0
  return {
    text,
    usage: {
      inputTokens: data.usage?.total_input_tokens ?? 0,
      // ── Week 4 ─────────────────────────────────────────────────────────────────────────────
      // Google reports the thinking in its own field and leaves it out of the output count. It is
      // billed as output, so it is added in here: "tokens out" on every screen is what you pay for.
      outputTokens: (data.usage?.total_output_tokens ?? 0) + thoughtTokens,
      thoughtTokens,
      // ── end Week 4 ─────────────────────────────────────────────────────────────────────────
      totalTokens: data.usage?.total_tokens ?? 0,
    },
  }
}
