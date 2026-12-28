/**
 * Tells "no connection" apart from other failures, so a dropped network never looks like a problem with the wallet.
 *
 * Roadmap: R9.68, R9.84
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

/**
 * What to say when Stellar's RPC doesn't answer, or undefined if that isn't what went wrong. The error itself may
 * only say "Could not read the rule on-chain", which looks like a problem with the wallet.
 */
export function rpcDown(e: unknown, rpcUrl: string): string | undefined {
  if (!causesOf(e).some((c) => c.message === 'Could not reach Stellar RPC')) return undefined;
  return `Could not reach ${rpcUrl}. Check your connection or VPN, then try again. If your network blocks it, set RPC_URL to another public testnet RPC (Penny's README names one).`;
}
