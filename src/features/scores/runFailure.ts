// NEW IN WEEK 8 (December 14). This file did not exist before. It has no imports, so the server tests can load it.

/**
 * What to tell the class when a run comes back as an error (December 14, after a run failed with no
 * reason given). The scoring route always explains itself in JSON. An empty reply is the dev proxy's:
 * the connection to the server dropped mid-run, most often because `npm run dev` restarted the server
 * after it saw a file change. Any other reply means the server itself hit an error.
 */
export function runFailure(reply: string): string {
  try {
    const error = (JSON.parse(reply) as { error?: unknown }).error
    if (typeof error === 'string' && error) return error
  } catch {
    // not JSON: one of the two cases below
  }
  if (reply.trim() === '')
    return 'The connection to the server dropped during the run, so nothing was scored or saved. The usual cause: npm run dev restarts the server when it sees a file change, and that cuts a run short. Press Run again. For class, start the app with npm run class, which never restarts on its own.'
  return 'The server hit an error during the run, so nothing was saved. Its terminal shows the details. Press Run again.'
}
