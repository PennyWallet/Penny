/**
 * Node Platform for core: the file store, a secret-backed key store, and warnings on stderr (stdout carries
 * only what was bought or asked for, so output can be piped).
 *
 * Roadmap: R8.02 · Design: ARCHITECTURE.md §6.8, §8.3
 */
import { createSecretKeyStore, type Platform } from '@penny/core';
import open from 'open';
import type { FileStorage } from './file-store.js';
import { fetchFollowing } from './redirects.js';

export function nodePlatform(storage: FileStorage): Platform {
  return {
    store: storage.store,
    keyStore: createSecretKeyStore(storage.vault),
    logger: {
      info: () => undefined,
      warn: (m) => void process.stderr.write(`${m}\n`),
      error: (m) => void process.stderr.write(`${m}\n`),
    },
    now: () => Date.now(),
    // No browser on this machine is fine: the link is printed too.
    openUrl: (url) =>
      void open(url).then(
        (child) => child.on('error', () => undefined),
        () => undefined,
      ),
    // A script must never hang on a dead site. After signing, a timeout counts as "result unknown", never "failed".
    fetch: (input, init) =>
      fetchFollowing(input instanceof Request ? input.url : String(input), {
        ...init,
        signal: AbortSignal.any([
          AbortSignal.timeout(120_000),
          ...(init?.signal ? [init.signal] : []),
        ]),
      }),
  };
}
