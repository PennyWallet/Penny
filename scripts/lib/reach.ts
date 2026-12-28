/**
 * When a service doesn't answer, says which one, why, and what to try. Node alone only says "fetch failed".
 *
 * Roadmap: R9.80, R9.83
 */
import { TESTNET_PASSPHRASE } from '@penny/core';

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

/** RPC_URL may name any server, so this also refuses one that isn't on testnet. */
export async function reachTestnet(
  rpcUrl: string,
  getNetwork: () => Promise<{ passphrase: string }>,
  tryThis: string,
): Promise<void> {
  const { passphrase } = await reach(rpcUrl, getNetwork, tryThis);
  if (passphrase !== TESTNET_PASSPHRASE)
    throw new Error(
      `RPC_URL must be a Stellar testnet RPC, and ${rpcUrl} isn't. Penny never touches mainnet.`,
    );
}
