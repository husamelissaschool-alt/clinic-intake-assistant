// NEW IN WEEK 3. This file did not exist in the baseline.
//
// Trying again, with a pause. The provider sometimes answers "busy" (429), "overloaded" (503) or
// not at all. Those failures are temporary: the same request a moment later usually works. Other
// failures are permanent: a refused key (401) or an unknown model (404) will fail the same way a
// thousand times. This file knows the difference and retries only the temporary ones.
//
// It retries in ONE place, on the server. The page never retries. If both did, three attempts by
// the page times three by the server would be nine requests from one click.
import { ProviderError } from './gemini.ts'

/** The three numbers that bound a retry. Each feature writes its own, next to its call. */
export type RetryLimits = {
  /** How many tries in all, the first one included. 3 means "at most two more attempts". */
  maxAttempts: number
  /** The pause before the second attempt. It doubles before each attempt after that. */
  firstPauseMs: number
  /** A random extra wait, 0 to this many ms, so many callers do not all retry in the same instant. */
  jitterMs: number
}

/** Pieces the tests replace, so a test of a 2 s pause does not take 2 s. */
export type RetryDeps = {
  sleep?: (ms: number) => Promise<void>
  random?: () => number // 0 to 1, like Math.random
}

/** What a retried call gives back: the value and how many attempts it took to get it. */
export type Retried<T> = { value: T; attempts: number }

/** An error that carries how many attempts were made before it was thrown. */
export type AttemptedError = Error & { attempts?: number }

/**
 * The first question in the flowchart: could the same request succeed a moment later?
 *   429  the provider asked us to wait          yes, wait and retry
 *   500  the provider broke on its side         yes, it may be fine next time
 *   503  the provider is overloaded             yes
 *   504  our time limit ran out                 yes, the next attempt may be quicker
 *   0    the request never reached the provider yes, the network may be back
 * Everything else is permanent until a person changes something: 400 (bad request), 401 and 403
 * (the key), 404 (the model name), and 502 (the answer was unusable).
 */
export function isRetryable(error: unknown): boolean {
  if (!(error instanceof ProviderError)) return false
  return error.status === 0 || error.status === 429 || error.status === 500 || error.status === 503 || error.status === 504
}

/** How long to pause before attempt `n` (2 for the second attempt). Doubles each time, plus jitter. */
export function pauseBefore(attempt: number, limits: RetryLimits, random: () => number = Math.random): number {
  return limits.firstPauseMs * 2 ** (attempt - 2) + Math.floor(random() * limits.jitterMs)
}

/**
 * Runs `call` until it succeeds or the attempts are used up. This is the flowchart of the week:
 *
 *   call ──fails──▶ could it succeed later? ──no──▶ stop, throw the error
 *                        │ yes
 *                        ▼
 *                  attempts left? ──no──▶ stop, throw the error
 *                        │ yes
 *                        ▼
 *                  wait (the pause grows), then call again
 *
 * The error that is finally thrown carries `attempts`, so the caller can say how many were made.
 */
export async function withRetry<T>(call: () => Promise<T>, limits: RetryLimits, deps: RetryDeps = {}): Promise<Retried<T>> {
  const sleep = deps.sleep ?? ((ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)))
  const random = deps.random ?? Math.random
  for (let attempt = 1; ; attempt++) {
    try {
      return { value: await call(), attempts: attempt }
    } catch (error) {
      // Both questions must be answered "yes" to go around again.
      const again = isRetryable(error) && attempt < limits.maxAttempts
      if (!again) {
        if (error instanceof Error) (error as AttemptedError).attempts = attempt
        throw error
      }
      await sleep(pauseBefore(attempt + 1, limits, random))
    }
  }
}
