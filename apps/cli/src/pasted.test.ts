/** Roadmap: R9.70 */
import { describe, expect, it } from 'vitest';
import { ruleProblem, walletProblem } from './pasted.js';

const WALLET = `C${'A'.repeat(55)}`;

describe('pasted wallet and rule', () => {
  it('accepts a wallet address and a rule number, with stray spaces', () => {
    expect(walletProblem(` ${WALLET}\n`)).toBeUndefined();
    expect(ruleProblem(' 4 ')).toBeUndefined();
  });

  it("says when it's a seller's address or the rule number instead", () => {
    expect(walletProblem(`G${'A'.repeat(55)}`)).toMatch(/seller or a device, not your wallet/);
    expect(walletProblem('3')).toMatch(/looks like the rule number/);
  });

  it('explains anything else', () => {
    for (const bad of ['', WALLET.slice(1), `${WALLET}A`, WALLET.toLowerCase()])
      expect(walletProblem(bad)).toMatch(/isn't a wallet address/);
    for (const bad of ['', '-1', '4a', '1234567890', WALLET])
      expect(ruleProblem(bad)).toMatch(/is a number/);
  });
});
