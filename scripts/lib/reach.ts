/**
 * When a service doesn't answer, says which one, why, and what to try. Node alone only says "fetch failed".
 *
 * Roadmap: R9.80
 */

/** Node puts the useful part (ENOTFOUND, ECONNREFUSED, a certificate problem) in the cause; the Stellar SDK drops it. */
function reasonFor(e: unknown): string {
  const cause = e instanceof Error && e.cause instanceof Error ? e.cause : e;
  if (!(cause instanceof Error) || cause.message === 'fetch failed') return 'no answer';
  return 'code' in cause && typeof cause.code === 'string' ? cause.code : cause.message;
}

export async function reach<T>(url: string, call: () => Promise<T>, tryThis: string): Promise<T> {
  try {
    return await call();
  } catch (e) {
    throw new Error(`Couldn't reach ${url} (${reasonFor(e)}).\n  ${tryThis}`, { cause: e });
  }
}
