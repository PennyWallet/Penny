/** Roadmap: R9.71 */
import type { NamedRule } from '@penny/core';
import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';
import { onChainLimits, type LimitsIo } from './on-chain-limits.js';

const config = loadConfig({}, false);
const WALLET = `C${'A'.repeat(55)}`;
const device = (id: number, policies: string[]): NamedRule => ({
  id,
  name: `dev:${id}`,
  context_type: { tag: 'CallContract', values: [config.usdcSac] },
  signers: [],
  policies,
});
const owner: NamedRule = {
  ...device(0, []),
  name: 'owner',
  context_type: { tag: 'Default', values: [] },
};

function io(rules: NamedRule[]): LimitsIo {
  return {
    listRules: () => Promise.resolve(rules),
    reader: {
      spendingLimitData: () =>
        Promise.resolve({
          spending_limit: 50_000_000n,
          period_ledgers: 17_280,
          cached_total_spent: 0n,
          // The first has left the window, the second is on its edge and still counts.
          spending_history: [
            { amount: 9_000_000n, ledger_sequence: 82_719 },
            { amount: 500_000n, ledger_sequence: 82_720 },
          ],
          ledger: 100_000,
        }),
      sellerUsage: () => Promise.resolve({ limit: 10_000_000n, spent: 700_000n }),
    },
    rules: {
      getRule: () => Promise.resolve(undefined),
      getSellers: () =>
        Promise.resolve({
          defaultLimit: 0n,
          periodLedgers: 17_280,
          budgets: new Map([['GSELLER', 10_000_000n]]),
        }),
    },
  };
}

describe('onChainLimits', () => {
  it('shows each rule in order: the unlimited passkey, a limit with what is left out, and sellers', async () => {
    const seller = device(4, [config.siteBudgetPolicy ?? '']);
    const text = (
      await onChainLimits(
        io([seller, device(1, [config.spendingLimitPolicy]), owner]),
        WALLET,
        config,
      )
    ).join('\n');
    expect(text.match(/^Rule \d/gm)).toEqual(['Rule 0', 'Rule 1', 'Rule 4']);
    expect(text).toMatch(/A passkey, no spending limit/);
    expect(text).toMatch(/Limit: 5\.00 USDC every 17280 ledgers \(about a day\)/);
    expect(text).toMatch(/Spent in that window: 0\.05 USDC/);
    expect(text).toMatch(/Sellers: any\n/);
    expect(text).toMatch(
      /Sellers: only these, 1\.00 USDC at most together every 17280 ledgers \(about a day\)\n\s+GSELLER {2}up to 1\.00 USDC, 0\.07 spent/,
    );
    expect(text).not.toMatch(/NO spending limit/);
    expect(text).toMatch(/not on-chain: --max/);
    expect(text).toMatch(/--context_rule_id 1 --smart_account C/);
  });

  it('shows both limits of a terminal paired before D48', async () => {
    const both = device(1, [config.spendingLimitPolicy, config.siteBudgetPolicy ?? '']);
    const text = (await onChainLimits(io([both]), WALLET, config)).join('\n');
    expect(text).toMatch(/Limit: 5\.00 USDC/);
    expect(text).toMatch(/Sellers: only these/);
  });

  it("names a contract to ask even when approved sellers are the wallet's only limit", async () => {
    const text = (
      await onChainLimits(io([owner, device(3, [config.siteBudgetPolicy ?? ''])]), WALLET, config)
    ).join('\n');
    expect(text).toContain(
      `--id ${config.siteBudgetPolicy ?? '?'} -- get_config --context_rule_id 3`,
    );
  });

  it('is an error, never "any seller", when the list cannot be read', async () => {
    const down = io([device(3, [config.siteBudgetPolicy ?? ''])]);
    down.rules.getSellers = () => Promise.reject(new Error('down'));
    await expect(onChainLimits(down, WALLET, config)).rejects.toThrow('down');
  });

  it('says so when a device has no limit Penny knows', async () => {
    const text = (await onChainLimits(io([owner, device(2, [])]), WALLET, config)).join('\n');
    expect(text).toMatch(/NO spending limit/);
    expect(text).not.toMatch(/stellar contract invoke/);
  });
});
