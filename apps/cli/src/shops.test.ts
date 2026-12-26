/**
 * Approved shops: which address counts as which shop, and that an empty list pays nobody.
 *
 * Roadmap: R9.60
 */
import { describe, expect, it } from 'vitest';
import { mayPay, shopOrigin, withoutShop, withShop } from './shops.js';

const SHOP = 'https://shop.test';

describe('approved shops', () => {
  it('reads a shop from a page address, a bare name and a local port', () => {
    expect(shopOrigin('https://Shop.test/a/b?key=1')).toBe(SHOP);
    expect(shopOrigin(' shop.test ')).toBe(SHOP);
    expect(shopOrigin('http://localhost:8787/article')).toBe('http://localhost:8787');
    expect(shopOrigin('shop.test:8443')).toBe('https://shop.test:8443');
  });

  it('refuses what is not a web address', () => {
    for (const bad of ['', '  ', 'ftp://shop.test', 'file:///etc/hosts', 'two words'])
      expect(() => shopOrigin(bad)).toThrow(/Not a web address/);
  });

  it('is off without a list, and pays nobody with an empty one', () => {
    expect(mayPay(undefined, SHOP)).toBe(true);
    expect(mayPay([], SHOP)).toBe(false);
  });

  it('matches the exact site only', () => {
    expect(mayPay([SHOP], SHOP)).toBe(true);
    for (const other of [
      'http://shop.test',
      'https://shop.test:8443',
      'https://evil.shop.test',
      'https://shop.test.evil.test',
      shopOrigin('https://shop.test@evil.test/'),
    ])
      expect(mayPay([SHOP], other), other).toBe(false);
  });

  it('adds each shop once, and stays on after the last is removed', () => {
    const one = withShop(undefined, SHOP);
    expect(withShop(one, SHOP)).toEqual([SHOP]);
    expect(withoutShop(one, SHOP)).toEqual([]);
    expect(withoutShop(undefined, SHOP)).toBeUndefined();
  });
});
