/** Roadmap: R9.77, R9.92 */
import { PennyError } from '@penny/core';
import { describe, expect, it } from 'vitest';
import { refusalHint } from './refusal-hint.js';

const URL_ = 'https://shop.test/report';

describe('refusalHint', () => {
  it('says how to pair for a shop that refuses the wallet, on the site this terminal uses', () => {
    const e = new PennyError('WALLET_NOT_ACCEPTED');
    expect(refusalHint(e, URL_, false)).toContain(`stellar-pay login --seller ${URL_}`);
    expect(refusalHint(e, URL_, true)).toContain(`stellar-pay --local login --seller ${URL_}`);
  });

  it('explains a fee the shop will not pay', () => {
    expect(refusalHint(new PennyError('FEE_TOO_HIGH'), URL_, false)).toMatch(/network fees/);
  });

  it('says why it stopped at a changed price', () => {
    expect(refusalHint(new PennyError('PRICE_CHANGED'), URL_, false)).toMatch(/could pay twice/);
  });

  it('adds nothing to any other failure', () => {
    for (const e of [new PennyError('MERCHANT_REJECTED'), new Error('WALLET_NOT_ACCEPTED'), 'x'])
      expect(refusalHint(e, URL_, false)).toBeUndefined();
  });
});
