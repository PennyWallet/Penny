/** Roadmap: R9.68, R9.84 */
import { PennyError, rpcChainIo, type RpcChainOptions } from '@penny/core';
import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';
import { rootCause, rpcDown, unreachable } from './unreachable.js';

const signing = (cause: unknown) =>
  new PennyError('SIGNING_FAILED', 'Could not sign the payment', { cause });

describe('unreachable', () => {
  it('finds a lost connection anywhere in the causes, by message or code', () => {
    expect(unreachable(new TypeError('fetch failed'))).toBe(true);
    const reset = Object.assign(new Error('read'), { code: 'ECONNRESET' });
    expect(unreachable(signing(new Error('rpc', { cause: reset })))).toBe(true);
  });

  it('never blames the connection for a chain refusal or a bug', () => {
    for (const m of ['HostError: Error(Auth, InvalidAction)', 'Cannot read properties of null'])
      expect(unreachable(signing(new Error(m)))).toBe(false);
  });

  it('gives the deepest cause in one short line', () => {
    expect(rootCause(signing(new Error(`why\nEvent log`)))).toBe('why');
    expect(rootCause(signing(new Error('x'.repeat(500))))).toHaveLength(160);
  });
});

describe('rpcDown', () => {
  const RPC = 'https://rpc.test';

  it("names Stellar's server when a chain read gets no answer, whatever the error on top says", async () => {
    const simulateTransaction = () => Promise.reject(new Error('fetch failed'));
    const config = loadConfig({}, false);
    const chain = rpcChainIo(config, {
      walletContractId: () => Promise.resolve(undefined),
      server: { simulateTransaction } as unknown as NonNullable<RpcChainOptions['server']>,
    });
    const cause: unknown = await chain.rules.getRule(config.usdcSac, 1).catch((e: unknown) => e);
    const login = new PennyError('NETWORK_ERROR', 'Could not read the rule on-chain', { cause });
    expect(rpcDown(login, RPC)).toMatch(/^Could not reach https:\/\/rpc\.test\..*RPC_URL/);
  });

  it('leaves every other failure alone', () => {
    const read = new PennyError('NETWORK_ERROR', 'Could not read the approved sellers');
    for (const e of [read, new Error('fetch failed'), 'gone'])
      expect(rpcDown(e, RPC)).toBeUndefined();
  });
});
