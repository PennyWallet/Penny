/**
 * Tells "no connection" apart from other failures, so a dropped network never looks like a problem with the wallet.
 *
 * Roadmap: R9.68
 */
const NO_CONNECTION =
  /fetch failed|network error|socket hang up|timed? ?out|\b(ECONNRESET|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|EPIPE|ENETUNREACH|EHOSTUNREACH|UND_ERR_\w+)\b/i;

function causesOf(e: unknown): Error[] {
  const all: Error[] = [];
  for (let c: unknown = e; c instanceof Error && all.length < 6; c = c.cause) all.push(c);
  return all;
}

export function unreachable(e: unknown): boolean {
  return causesOf(e).some(
    (c) => NO_CONNECTION.test(c.message) || ('code' in c && NO_CONNECTION.test(String(c.code))),
  );
}

/** The first line of the deepest cause, short enough for one terminal line. */
export function rootCause(e: unknown): string {
  return (causesOf(e).at(-1)?.message.split('\n')[0] ?? '').slice(0, 160);
}
