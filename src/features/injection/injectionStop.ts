// ── Week 9 ─────────────────────────────────────────────────────────────────────────────────────
// NEW IN WEEK 9: tells the page when a request was refused by the injection check.
//
// A card keeps its last answer while the page is open. When the injection check stops a form, that
// old answer was made from the same form without the check, so the page must not show it under the
// stop. The server's sentences for a stop always start one of these ways (server/injectionCheck.ts),
// and a test checks that they still do.

/** The words every injection-check refusal starts with. */
export const INJECTION_STOP_STARTS = ['Stopped by the injection check', 'The injection check']

/** True when an error sentence from the server is a refusal by the injection check. */
export function isInjectionStop(message: string): boolean {
  return INJECTION_STOP_STARTS.some((start) => message.startsWith(start))
}
// ── end Week 9 ─────────────────────────────────────────────────────────────────────────────────
