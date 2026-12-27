/** Roadmap: R9.68 */
import { PennyError } from '@penny/core';
import { describe, expect, it } from 'vitest';
import { rootCause, unreachable } from './unreachable.js';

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
