/**
 * --yes, --max and approved shops: exact boundary, the default ceiling, no prompt without a terminal, and never "trust".
 *
 * Roadmap: R8.02, R9.60
 */
import type { PaymentRequest } from '@penny/core';
import { describe, expect, it, vi } from 'vitest';
import { createApprover } from './approver.js';

const req = (amount: bigint) =>
  ({
    amount,
    origin: 'https://shop.test',
    displayDomain: 'shop.test',
    resourceUrl: 'https://shop.test/a?key=1',
  }) as PaymentRequest;
const ask = { kind: 'ask', reason: 'untrusted_site' } as never;
const newPrice = { kind: 'ask', reason: 'price_changed' } as never;
const yes = { approved: true, trustSite: false };

describe('approver', () => {
  it('--yes pays up to --max, and refuses one unit more', async () => {
    const a = createApprover({ yes: true, max: 2_500_000n, confirm: undefined });
    expect(await a.ask(req(2_500_000n), ask)).toEqual(yes);
    await expect(a.ask(req(2_500_001n), ask)).rejects.toMatchObject({ code: 'OVER_CAP' });
  });

  it('--yes alone stops at 0.10', async () => {
    const a = createApprover({ yes: true, max: undefined, confirm: undefined });
    expect(await a.ask(req(1_000_000n), ask)).toEqual(yes);
    await expect(a.ask(req(1_000_001n), ask)).rejects.toMatchObject({ code: 'OVER_CAP' });
  });

  it('--yes never pays a second price for one page, even a lower one', async () => {
    const a = createApprover({ yes: true, max: 10n, confirm: () => Promise.resolve(true) });
    for (const amount of [1n, 10n])
      await expect(a.ask(req(amount), newPrice)).rejects.toMatchObject({ code: 'PRICE_CHANGED' });
  });

  it('warns a person that the first payment may still be taken', async () => {
    const confirm = vi.fn((_q: string) => Promise.resolve(true));
    const a = createApprover({ yes: false, max: undefined, confirm });
    expect(await a.ask(req(900_000n), newPrice)).toEqual(yes);
    expect(confirm.mock.calls[0]?.[0]).toMatch(
      /now asks 0\.09 USDC\. .*could still take the first/,
    );
  });

  it('--max holds at the prompt too, and is not asked about', async () => {
    const confirm = vi.fn(() => Promise.resolve(true));
    const a = createApprover({ yes: false, max: 10n, confirm });
    await expect(a.ask(req(11n), ask)).rejects.toMatchObject({ code: 'OVER_CAP' });
    expect(confirm).not.toHaveBeenCalled();
  });

  it('asks a person, showing the price and path but not the query', async () => {
    const confirm = vi.fn((_q: string) => Promise.resolve(false));
    const a = createApprover({ yes: false, max: undefined, confirm });
    expect(await a.ask(req(2_500_000n), ask)).toEqual({ approved: false });
    expect(confirm.mock.calls[0]?.[0]).toBe('Pay 0.25 USDC to shop.test for /a? [y/N] ');
  });

  it('refuses a shop that is not approved, with --yes or a person there', async () => {
    const confirm = vi.fn(() => Promise.resolve(true));
    for (const shops of [[], ['https://other.test']])
      for (const flag of [true, false]) {
        const a = createApprover({ yes: flag, max: 10n, shops, confirm });
        await expect(a.ask(req(1n), ask)).rejects.toMatchObject({ code: 'USER_REJECTED' });
      }
    expect(confirm).not.toHaveBeenCalled();
  });

  it('an approved shop still has to stay under --max', async () => {
    const a = createApprover({
      yes: true,
      max: 10n,
      shops: ['https://shop.test'],
      confirm: undefined,
    });
    expect(await a.ask(req(10n), ask)).toEqual(yes);
    await expect(a.ask(req(11n), ask)).rejects.toMatchObject({ code: 'OVER_CAP' });
  });

  it('refuses without a terminal or --yes', async () => {
    const a = createApprover({ yes: false, max: 10n, confirm: undefined });
    await expect(a.ask(req(1n), ask)).rejects.toThrow(/--yes/);
  });

  it('refuses a seller the terminal was not paired for, whatever the shop is called', async () => {
    const pay = (payTo: string) =>
      createApprover({
        yes: true,
        max: undefined,
        shops: ['https://shop.test'],
        sellers: [{ address: 'GGOOD', name: 'shop.test' }],
        confirm: undefined,
      }).ask({ ...req(10n), payTo }, ask);
    expect(await pay('GGOOD')).toEqual(yes);
    await expect(pay('GOTHER')).rejects.toMatchObject({ code: 'USER_REJECTED' });
  });
});
