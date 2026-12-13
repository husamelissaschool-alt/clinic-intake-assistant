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
//
// Week 5 adds streamText() at the end of the file: the same request with "stream": true, and a
// conversation instead of one piece of input. The answer arrives a piece at a time and each piece
// is handed on as it comes. Every Week 5 change sits between "Week 5" and "end Week 5" markers.
//
// Week 6 adds a second kind of call at the end of the file: embedTexts(), which turns texts into
// vectors with an embedding model (EMBEDDING_MODEL, the constant beside MODEL in purpose, written
// at the end). Every Week 6 change sits between "Week 6" and "end Week 6" markers.
//
// Week 7 lets the input be a list of parts, so that a picture can travel beside the text, and lets
// streamText offer the model a tool and hand back its request to use it. Every Week 7 change sits between "Week 7" and "end Week 7" markers.

// ── Week 5 ─────────────────────────────────────────────────────────────────────────────────────
import { createSseReader } from './sse.ts'
// ── end Week 5 ─────────────────────────────────────────────────────────────────────────────────

/**
 * The default model. A small, fast model is enough for four lines of plain text.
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
  // ── Week 7 ────────────────────────────────────────────────────────────────────────────────────
  /** Set when the model did not answer but asked for a tool. `text` is then usually empty. */
  toolRequest?: ToolRequest
  // ── end Week 7 ────────────────────────────────────────────────────────────────────────────────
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

// ── Week 7 ──────────────────────────────────────────────────────────────────────────────────────
/**
 * One part of an input: some text, an image, or a document (a PDF). The bytes of a file travel
 * inside the JSON as base64 text, with the kind of file beside them.
 */
export type InputPart =
  | { type: 'text'; text: string }
  | { type: 'image' | 'document'; data: string; mime_type: string }

/** What a feature may hand to the model: plain text, as since Week 2, or a list of parts. */
export type ModelInput = string | InputPart[]

/** A tool as the model is told about it: its name, when to use it, and what it needs, as a JSON schema. */
export type Tool = { type: 'function'; name: string; description: string; parameters: object }

/** A step of the conversation that is kept exactly as it is: the model's own, or the result of a tool. */
export type ModelStep = { type: string; [field: string]: unknown }

/** The model asking for a tool: which one, the id its result must carry, and all its steps so far, to send back unchanged. */
export type ToolRequest = { name: string; callId: string; steps: ModelStep[] }
// ── end Week 7 ──────────────────────────────────────────────────────────────────────────────────

type Options = {
  apiKey: string // read from the settings file or the environment by index.ts; never written in code
  model?: string // the model name to call; the default above when not given
  system: string // the instructions: who the model is and what shape the answer takes
  input: ModelInput // the text to work on: here, one intake form. Week 7: or text and a scan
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
        // Week 7: text goes as it is, as before. A list of parts goes as one user turn that holds them.
        input: typeof opts.input === 'string' ? opts.input : [{ type: 'user_input', content: opts.input }],
        generation_config: {
          // Week 4: this cap counts the thinking tokens too, so a feature that asks for more
          // thinking must leave room for it (see reviewVersions.ts).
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

// ── Week 5 ─────────────────────────────────────────────────────────────────────────────────────

/**
 * One turn of a conversation, in Google's shape. The API remembers nothing between calls, so a
 * conversation is sent whole every time: the nurse's turns as user_input, the model's earlier
 * answers as model_output, oldest first, ending with the new question.
 */
export type Step = { type: 'user_input' | 'model_output'; content: { type: 'text'; text: string }[] }

type StreamOptions = {
  apiKey: string
  model?: string
  system: string
  /** The whole conversation so far, ending with the nurse's new question. Week 7: or with a tool's result. */
  input: (Step | ModelStep)[]
  maxOutputTokens?: number
  thinkingLevel?: ThinkingLevel
  /** How long to wait for the first piece of text. Most of the wait is the model reading and thinking. */
  firstPieceMs?: number
  /** How long the whole answer may take, first piece to last. */
  totalMs?: number
  /** Called with each piece of the answer as it arrives. */
  onText: (piece: string) => void
  // ── Week 7 ────────────────────────────────────────────────────────────────────────────────────
  /** The tools the model may ask for. Left out, it can only answer. */
  tools?: Tool[]
  // ── end Week 7 ────────────────────────────────────────────────────────────────────────────────
  fetchFn?: typeof fetch
}

/** The parts of Google's stream events that the adapter reads. Everything else is ignored. */
type StreamEvent = {
  event_type?: string
  index?: number
  step?: { type?: string; [field: string]: unknown } // Week 7: kept whole, to send back after a tool
  delta?: { type?: string; text?: string; signature?: string }
  interaction?: InteractionResponse
  error?: { code?: number | string; message?: string }
}

/**
 * Asks the model for an answer and hands it on a piece at a time. Resolves with the whole text and
 * the token counts once the provider says it is finished. Throws ProviderError on any failure,
 * including a failure after some pieces were already handed on: the caller decides what that means.
 */
export async function streamText(opts: StreamOptions): Promise<Generated> {
  const firstPieceMs = opts.firstPieceMs ?? 15_000
  const totalMs = opts.totalMs ?? 45_000
  // Two time limits, one controller. Whichever limit passes first cancels the request, and the
  // reason is kept so the catch below can say which limit it was.
  const controller = new AbortController()
  let timedOut: ProviderError | null = null
  const stopAfter = (ms: number, message: string) =>
    setTimeout(() => {
      timedOut = new ProviderError(504, message)
      controller.abort()
    }, ms)
  let firstPieceTimer: ReturnType<typeof setTimeout> | undefined = stopAfter(firstPieceMs, `No text arrived within ${firstPieceMs / 1000} seconds.`)
  const totalTimer = stopAfter(totalMs, `The answer took longer than ${totalMs / 1000} seconds.`)
  // Reading waits on the network; this promise lets a time limit interrupt that wait too.
  const aborted = new Promise<never>((_, reject) => controller.signal.addEventListener('abort', () => reject(new Error('aborted'))))
  aborted.catch(() => {}) // only ever read through Promise.race below

  // Which step each index belongs to. Text is read only from the model_output step, never from a
  // thought step, the same rule generateText follows with the whole answer.
  const stepTypes = new Map<number, string>()
  // Week 7: the model's steps as they arrived, in order. Only needed when it asks for a tool.
  const steps: ModelStep[] = []
  let text = ''
  let finished: InteractionResponse | null = null
  try {
    const response = await Promise.race([
      (opts.fetchFn ?? fetch)(ENDPOINT, {
        method: 'POST',
        headers: { 'x-goog-api-key': opts.apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: opts.model ?? MODEL,
          system_instruction: opts.system,
          input: opts.input,
          generation_config: {
            max_output_tokens: opts.maxOutputTokens ?? 1000,
            ...(opts.thinkingLevel && { thinking_level: opts.thinkingLevel }),
          },
          ...(opts.tools && { tools: opts.tools }), // Week 7
          store: false, // Google keeps nothing: the conversation lives in our database, not theirs
          stream: true, // send the answer as server-sent events, a piece at a time
        }),
        signal: controller.signal,
      }),
      aborted,
    ])
    if (!response.ok) throw new ProviderError(response.status, `The model answered with status ${response.status}.`)
    if (!response.body) throw new ProviderError(502, 'The model sent no stream.')

    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    const sse = createSseReader()
    const handle = (data: string) => {
      if (data === '[DONE]') return
      const event = JSON.parse(data) as StreamEvent
      switch (event.event_type) {
        case 'step.start':
          stepTypes.set(event.index ?? 0, event.step?.type ?? '')
          // ── Week 7 ────────────────────────────────────────────────────────────────────────────
          steps[event.index ?? 0] = { ...event.step, type: event.step?.type ?? '' }
          // A request for a tool is an answer too: the wait for the first piece is over.
          if (event.step?.type === 'function_call') clearTimeout(firstPieceTimer)
          // ── end Week 7 ────────────────────────────────────────────────────────────────────────
          break
        case 'step.delta':
          // Week 7: a thought's signature arrives after the step started, and belongs to it.
          if (event.delta?.signature) steps[event.index ?? 0].signature = event.delta.signature
          if (event.delta?.type === 'text' && event.delta.text && stepTypes.get(event.index ?? 0) === 'model_output') {
            // The first piece is here: its time limit is met, and only the total limit is left.
            clearTimeout(firstPieceTimer)
            firstPieceTimer = undefined
            text += event.delta.text
            steps[event.index ?? 0].content = [{ type: 'text', text }] // Week 7
            opts.onText(event.delta.text)
          }
          break
        case 'interaction.completed':
          finished = event.interaction ?? {}
          break
        case 'error':
          // Google can report a failure in the middle of a stream. Its words stay on the server.
          throw new ProviderError(Number(event.error?.code) || 500, `The model reported an error during the answer: ${event.error?.message ?? 'no detail'}`)
      }
    }
    for (;;) {
      const { done, value } = await Promise.race([reader.read(), aborted])
      if (done) break
      for (const event of sse.push(decoder.decode(value, { stream: true }))) handle(event.data)
    }
    for (const event of sse.end()) handle(event.data)
  } catch (error) {
    if (timedOut) throw timedOut
    if (error instanceof ProviderError) throw error
    // The connection dropped, before or during the answer. Status 0: nothing more arrived.
    throw new ProviderError(0, `The stream was interrupted: ${error instanceof Error ? error.message : String(error)}`)
  } finally {
    clearTimeout(firstPieceTimer)
    clearTimeout(totalTimer)
    controller.abort() // stop reading if we left early; does nothing after a clean finish
  }

  // A stream that closed without "completed" did not finish, however much text it carried.
  const result = finished as InteractionResponse | null
  if (!result) throw new ProviderError(0, 'The stream ended before the answer was complete.')
  // ── Week 7 ────────────────────────────────────────────────────────────────────────────────────
  // "requires_action" means that the model stopped to ask for a tool. Nothing has been run: this
  // only hands the request on. chat.ts decides what to do with it.
  const call = result.status === 'requires_action' ? steps.find((s) => s?.type === 'function_call') : undefined
  const toolRequest: ToolRequest | undefined = call && { name: String(call.name), callId: String(call.id), steps: steps.filter(Boolean) }
  // ── end Week 7 ────────────────────────────────────────────────────────────────────────────────
  if (!text.trim() && !toolRequest) throw new ProviderError(502, 'The model returned no text.')
  if (result.status === 'incomplete') throw new ProviderError(502, 'The answer was cut off by the output cap.')
  const thoughtTokens = result.usage?.total_thought_tokens ?? 0
  return {
    text: text.trim(),
    ...(toolRequest && { toolRequest }), // Week 7
    usage: {
      inputTokens: result.usage?.total_input_tokens ?? 0,
      outputTokens: (result.usage?.total_output_tokens ?? 0) + thoughtTokens,
      thoughtTokens,
      totalTokens: result.usage?.total_tokens ?? 0,
    },
  }
}
// ── end Week 5 ─────────────────────────────────────────────────────────────────────────────────

// ── Week 6 ─────────────────────────────────────────────────────────────────────────────────────

/**
 * The embedding model: the one that turns a text into a vector. A different kind of model from
 * MODEL above, called on a different endpoint, and chosen here, not in Settings: vectors made by
 * two models cannot be compared, so the index and every query must come from the same one, and
 * the question "which model made this index" must have one answer (documentIndex.ts checks it).
 * Google documents this model first and calls it the latest; it is free on the free tier; and a
 * shortened vector comes back already normalized, so no code of ours has to normalize anything.
 * Its one cost: it takes no task-type field. The task is written into the text (embeddingText).
 * NOT YET CONFIRMED BY A LIVE CALL on the work computer: see the Week 6 notes. The fallback, if
 * the free tier refuses it, is gemini-embedding-001 with a taskType field.
 */
export const EMBEDDING_MODEL = 'gemini-embedding-2'

/**
 * How many numbers a vector has. One of Google's recommended sizes (768, 1536, 3072). A quarter
 * the storage and the arithmetic of the default 3072, for a few dozen passages whose differences
 * are coarse. Stored with every passage; a stored vector of another size is never compared.
 */
export const EMBEDDING_DIMENSIONS = 768

/** The batch endpoint: several texts in one request, one vector back for each. */
const embeddingEndpoint = (model: string) => `https://generativelanguage.googleapis.com/v1beta/models/${model}:batchEmbedContents`

/** What a text is for. A passage is indexed once; a query is compared against the index. */
export type EmbedKind = 'passage' | 'query'

/** One text to embed. The title (document and section) goes into a passage's text, as Google's guide asks. */
export type EmbedInput = { text: string; title?: string }

/** What the adapter returns: one vector per text, in the same order, and the token count if the provider reported one. */
export type Embedded = {
  vectors: number[][]
  usage: { inputTokens: number; outputTokens: number; totalTokens: number }
}

/**
 * The text that is actually embedded. gemini-embedding-2 has no task-type field; Google's guide
 * says to write the task into the text in this exact form, so that a passage and a query are
 * embedded as the two different kinds of text they are. The rest of the server never sees the
 * prefix: passages.ts and retrieval.ts work with the plain text.
 */
export function embeddingText(kind: EmbedKind, input: EmbedInput): string {
  if (kind === 'query') return `task: search result | query: ${input.text}`
  return `title: ${input.title ?? 'none'} | text: ${input.text}`
}

type EmbedOptions = {
  apiKey: string
  model?: string
  texts: EmbedInput[]
  kind: EmbedKind
  dimensions?: number
  timeoutMs?: number
  fetchFn?: typeof fetch
}

/** The parts of the provider's reply that the adapter reads. */
type EmbedResponse = {
  embeddings?: { values?: number[] }[]
  usageMetadata?: { promptTokenCount?: number; totalTokenCount?: number }
}

/**
 * Sends several texts and returns one vector for each. Throws ProviderError on any failure, the
 * same statuses as generateText, so retry.ts and callModel.ts treat both kinds of call alike.
 * Each text is its own request inside the batch: this model merges several parts of one request
 * into one vector, which is not what an index wants.
 */
export async function embedTexts(opts: EmbedOptions): Promise<Embedded> {
  const model = opts.model ?? EMBEDDING_MODEL
  const dimensions = opts.dimensions ?? EMBEDDING_DIMENSIONS
  const timeoutMs = opts.timeoutMs ?? 20_000
  let data: EmbedResponse
  try {
    const response = await (opts.fetchFn ?? fetch)(embeddingEndpoint(model), {
      method: 'POST',
      headers: { 'x-goog-api-key': opts.apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requests: opts.texts.map((input) => ({
          model: `models/${model}`,
          content: { parts: [{ text: embeddingText(opts.kind, input) }] },
          outputDimensionality: dimensions,
        })),
      }),
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!response.ok) throw new ProviderError(response.status, `The embedding model answered with status ${response.status}.`)
    data = (await response.json()) as EmbedResponse
  } catch (error) {
    if (error instanceof ProviderError) throw error
    if (error instanceof Error && error.name === 'TimeoutError') throw new ProviderError(504, `The embedding call took longer than ${timeoutMs / 1000} seconds.`)
    throw new ProviderError(0, `The request did not reach the provider: ${error instanceof Error ? error.message : String(error)}`)
  }
  const vectors = (data.embeddings ?? []).map((e) => e.values ?? [])
  if (vectors.length !== opts.texts.length) throw new ProviderError(502, `Asked for ${opts.texts.length} vectors and got ${vectors.length}.`)
  const wrong = vectors.find((v) => v.length !== dimensions || v.some((n) => typeof n !== 'number'))
  if (wrong) throw new ProviderError(502, `A vector came back with ${wrong.length} numbers instead of ${dimensions}.`)
  const inputTokens = data.usageMetadata?.promptTokenCount ?? 0
  return { vectors, usage: { inputTokens, outputTokens: 0, totalTokens: data.usageMetadata?.totalTokenCount ?? inputTokens } }
}
// ── end Week 6 ─────────────────────────────────────────────────────────────────────────────────
