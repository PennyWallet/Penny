/** Roadmap: R9.69 */
import { PennyError } from '@penny/core';
import { describe, expect, it } from 'vitest';
import { refusedByChain } from './chain-refusal.js';

const failed = (cause: unknown) =>
  new PennyError('SIGNING_FAILED', 'Could not sign the payment', { cause });

describe('refusedByChain', () => {
  it('finds the refusal anywhere in the chain of causes', () => {
    const chain = new Error('Simulation failed: HostError: Error(Auth, InvalidAction)');
    expect(refusedByChain(failed(chain))).toBe(true);
    expect(refusedByChain(failed(new Error('wrapped', { cause: chain })))).toBe(true);
  });

  it('never calls an outage or another chain error a refusal', () => {
    for (const cause of [undefined, new Error('fetch failed'), new Error('Error(Contract, #10)')])
      expect(refusedByChain(failed(cause))).toBe(false);
  });
});
