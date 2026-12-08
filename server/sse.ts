// NEW IN WEEK 5. This file did not exist before.
//
// Reads a server-sent event stream: the format Google uses when it sends an answer a piece at a
// time. The stream is plain text in blocks separated by an empty line:
//
//   event: step.delta
//   data: {"index":1,"delta":{"type":"text","text":"The form says"},"event_type":"step.delta"}
//
//   event: done
//   data: [DONE]
//
// The network decides where one chunk of bytes ends and the next begins, and it may cut a block
// in the middle, or even a line. So the reader keeps what it has not finished reading and only
// hands out a block once its empty line has arrived. This file knows nothing about Google or
// about the model: it turns text into events, and gemini.ts decides what the events mean.

/** One block of the stream: its event name (empty when the block has none) and its data. */
export type SseEvent = { event: string; data: string }

/**
 * A reader for one stream. Give it each chunk of text as it arrives with push(); it returns the
 * events that chunk completed, in order. Call end() when the stream closes, for a last block that
 * had no empty line after it.
 */
export function createSseReader() {
  let pending = '' // text that has arrived but is not yet a whole block
  let held = '' // a \r at the very end of a chunk, until we know what follows it

  /** Turns one finished block into an event. Lines starting with ":" are comments and are skipped. */
  function toEvent(block: string): SseEvent | null {
    let event = ''
    const data: string[] = []
    for (const line of block.split('\n')) {
      if (line === '' || line.startsWith(':')) continue
      const colon = line.indexOf(':')
      const field = colon === -1 ? line : line.slice(0, colon)
      // The standard allows one space after the colon, and it is not part of the value.
      let value = colon === -1 ? '' : line.slice(colon + 1)
      if (value.startsWith(' ')) value = value.slice(1)
      if (field === 'event') event = value
      if (field === 'data') data.push(value)
    }
    // A block with no data line carries nothing to act on.
    return data.length > 0 ? { event, data: data.join('\n') } : null
  }

  /** Takes every complete block out of what has arrived so far. */
  function drain(): SseEvent[] {
    const events: SseEvent[] = []
    let end: number
    while ((end = pending.indexOf('\n\n')) !== -1) {
      const event = toEvent(pending.slice(0, end))
      pending = pending.slice(end + 2)
      if (event) events.push(event)
    }
    return events
  }

  return {
    push(chunk: string): SseEvent[] {
      // Some servers end lines with \r\n. Reading them as \n keeps one rule for the empty line. A
      // chunk that ends in \r waits for the next one, which may start with the \n that goes with it.
      const text = held + chunk
      held = text.endsWith('\r') ? '\r' : ''
      pending += (held ? text.slice(0, -1) : text).replace(/\r\n?/g, '\n')
      return drain()
    },
    end(): SseEvent[] {
      pending += held ? '\n' : ''
      held = ''
      const events = drain()
      const last = pending.trim() ? toEvent(pending) : null
      pending = ''
      return last ? [...events, last] : events
    },
  }
}
