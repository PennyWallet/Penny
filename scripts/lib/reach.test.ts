import { describe, expect, it } from 'vitest';
import { reach, reachTestnet } from './reach.js';

const failing = (e: unknown) => () => Promise.reject(e as Error);

describe('reach', () => {
  it('passes the answer on', async () => {
    expect(await reach('https://faucet.test', () => Promise.resolve(200), 'x')).toBe(200);
  });
  it('names the service, the reason and what to try', async () => {
    const cause = Object.assign(new Error('getaddrinfo ENOTFOUND faucet.test'), {
      code: 'ENOTFOUND',
    });
    await expect(
      reach(
        'https://faucet.test',
        failing(new TypeError('fetch failed', { cause })),
        'Check your connection.',
      ),
    ).rejects.toThrow("Couldn't reach https://faucet.test (ENOTFOUND).\n  Check your connection.");
  });
  it("uses the error's own words when it has no code", async () => {
    await expect(reach('https://rpc.test', failing(new Error('HTTP 503')), 'x')).rejects.toThrow(
      'https://rpc.test (HTTP 503)',
    );
  });
  it('says "no answer" when the error explains nothing, like the Stellar SDK\'s', async () => {
    for (const e of [new Error('fetch failed'), 'gone'])
      await expect(reach('https://rpc.test', failing(e), 'x')).rejects.toThrow('(no answer)');
  });
});

describe('reachTestnet', () => {
  const on = (passphrase: string) => () => Promise.resolve({ passphrase });

  it('accepts a testnet server and refuses any other network', async () => {
    await reachTestnet('https://rpc.test', on('Test SDF Network ; September 2015'), 'x');
    await expect(
      reachTestnet('https://rpc.test', on('Some Other Network ; 2026'), 'x'),
    ).rejects.toThrow("RPC_URL must be a Stellar testnet RPC, and https://rpc.test isn't.");
  });
  it('names the server that does not answer', async () => {
    await expect(
      reachTestnet('https://rpc.test', failing(new Error('fetch failed')), 'Set RPC_URL.'),
    ).rejects.toThrow("Couldn't reach https://rpc.test (no answer).\n  Set RPC_URL.");
  });
});
