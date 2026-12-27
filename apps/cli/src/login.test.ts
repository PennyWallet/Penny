/**
 * Pairing from the terminal: the loopback server answers only the web app, and nothing is saved until the rule
 * checks out on-chain. The web app's real sender (apps/web/src/lib/pairing-callback.ts) posts the same request.
 *
 * Roadmap: R8.02 · Req: L2
 */
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createPenny,
  DAILY_LIMIT_LEDGERS,
  parseApproveFragment,
  type OnChainRule,
} from '@penny/core';
import { describe, expect, it, vi } from 'vitest';
import { loadConfig } from './config.js';
import { createFileStorage } from './file-store.js';
import { createLogin } from './login.js';
import { startPairingServer } from './pairing-server.js';
import { nodePlatform } from './platform.js';

const WALLET = 'CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F';
const config = loadConfig({}, false);
const SELLER_POLICY = config.siteBudgetPolicy ?? '';

async function setup(
  rule: () => OnChainRule | undefined,
  limit = () => 10_000_000n,
  budgets = () => new Map<string, bigint>(),
) {
  const storage = createFileStorage(await mkdtemp(join(tmpdir(), 'penny-cli-')));
  const platform = nodePlatform(storage);
  const chain = {
    listRules: () => Promise.resolve([]),
    rules: {
      getRule: () => Promise.resolve(rule()),
      getLimit: () => Promise.resolve({ amount: limit(), periodLedgers: DAILY_LIMIT_LEDGERS }),
      getSellers: () =>
        Promise.resolve({
          defaultLimit: 0n,
          periodLedgers: DAILY_LIMIT_LEDGERS,
          budgets: budgets(),
        }),
    },
  };
  const penny = createPenny(platform, config, chain as never);
  let n = 0;
  return {
    storage,
    platform,
    login: createLogin({ config, platform, penny, storage, newId: () => `id${++n}` }),
  };
}
/** The key bytes the verifier would hold for this pairing. */
const keyBytes = (publicKey: string) => {
  const bits = [...publicKey]
    .map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0'))
    .join('');
  // A G-address is base32 of: version byte, 32 key bytes, 2 checksum bytes.
  return Uint8Array.from({ length: 32 }, (_, i) => parseInt(bits.slice(8 + i * 8, 16 + i * 8), 2));
};
const goodRule = (key: Uint8Array): OnChainRule => ({
  id: 3,
  context_type: { tag: 'CallContract', values: [config.usdcSac] },
  signers: [{ tag: 'External', values: [config.ed25519Verifier, key] }],
  policies: [config.spendingLimitPolicy],
});

describe('login', () => {
  it('links to the live web app by default, asking 1 USDC a day for this key', async () => {
    const { login } = await setup(() => undefined);
    const pending = await login.start('My laptop');
    const url = new URL(login.link(pending, 'http://127.0.0.1:5000/callback'));
    expect(url.origin).toBe('https://penny-wallet-app.vercel.app');
    expect(parseApproveFragment(url.hash)).toEqual({
      publicKey: pending.publicKey,
      label: 'My laptop',
      surface: 'cli',
      capUsdc: '10000000',
      callback: 'http://127.0.0.1:5000/callback',
    });
  });

  it('saves the wallet once the rule checks out, and retires an older key', async () => {
    let rule: OnChainRule | undefined;
    const { login, platform, storage } = await setup(() => rule);
    const pair = async () => {
      const { publicKey } = await login.start('t');
      rule = goodRule(keyBytes(publicKey));
      return login.finish({ contractId: WALLET, ruleId: 3 });
    };
    const first = await pair();
    const second = await pair();
    expect((await platform.store.wallet.get())?.contractId).toBe(WALLET);
    const devices = await platform.store.devices.list();
    expect(devices.map((d) => [d.id, d.revoked])).toEqual([
      [first.id, true],
      [second.id, false],
    ]);
    expect(await storage.vault.get(first.id)).toBeUndefined();
    expect(await storage.vault.get(second.id)).toBeDefined();
    await expect(login.finish({ contractId: WALLET, ruleId: 3 })).rejects.toThrow(/No pairing/);
  });

  it("refuses someone else's rule or a missing one, and can still be finished afterwards", async () => {
    let rule: OnChainRule | undefined;
    const { login, platform } = await setup(() => rule);
    const { publicKey } = await login.start('t');
    for (const bad of [undefined, goodRule(new Uint8Array(32))]) {
      rule = bad;
      await expect(login.finish({ contractId: WALLET, ruleId: 3 })).rejects.toThrow(/don't match/);
    }
    await expect(login.finish({ contractId: 'junk', ruleId: -1 })).rejects.toThrow(/don't match/);
    expect(await platform.store.wallet.get()).toBeUndefined();
    rule = goodRule(keyBytes(publicKey));
    await login.finish({ contractId: WALLET, ruleId: 3 });
  });
});

describe('login: the daily limit', () => {
  it('refuses a rule with another daily limit, and saves nothing', async () => {
    let key = new Uint8Array(32);
    let limit = 10_000_001n;
    const { login, platform } = await setup(
      () => goodRule(key),
      () => limit,
    );
    key = keyBytes((await login.start('t')).publicKey);
    const finish = () => login.finish({ contractId: WALLET, ruleId: 3 });
    await expect(finish()).rejects.toThrow(/daily limit on-chain is not the one/);
    expect(await platform.store.wallet.get()).toBeUndefined();
    limit = 10_000_000n;
    expect((await finish()).capPerPeriod).toBe(10_000_000n);
  });
});

describe('login: approved sellers', () => {
  const seller = { address: config.usdcIssuer, name: 'shop.test' };

  it('asks for them in the link, and saves nothing until the chain holds exactly that list', async () => {
    let key = new Uint8Array(32);
    let policies = [config.spendingLimitPolicy];
    let budgets = new Map<string, bigint>();
    const { login, platform } = await setup(
      () => ({ ...goodRule(key), policies }),
      () => 10_000_000n,
      () => budgets,
    );
    const pending = await login.start('agent', [seller]);
    key = keyBytes(pending.publicKey);
    expect(parseApproveFragment(new URL(login.link(pending)).hash).sellers).toEqual([seller]);
    const finish = () => login.finish({ contractId: WALLET, ruleId: 3 });
    // An older web app ignores the list and adds a plain rule.
    await expect(finish()).rejects.toThrow(
      /Rule 3 would let this terminal pay anyone.*revoke rule 3/,
    );
    // One from before D48 has both limits: most shops would refuse its payments.
    policies = [config.spendingLimitPolicy, SELLER_POLICY];
    await expect(finish()).rejects.toThrow(/Rule 3 has an older kind of limit.*revoke rule 3/);
    policies = [SELLER_POLICY];
    await expect(finish()).rejects.toThrow(/sellers on-chain are not the ones/);
    expect(await platform.store.wallet.get()).toBeUndefined();
    budgets = new Map([[seller.address, 10_000_000n]]);
    expect((await finish()).sellers).toEqual([seller]);
    // Kept in the file, so every later payment is checked against it.
    expect((await platform.store.devices.list()).at(-1)?.sellers).toEqual([seller]);
  });

  it('shares the daily limit between several, and saves what they can take together', async () => {
    let key = new Uint8Array(32);
    let each = 3_400_000n;
    const three = [config.usdcIssuer, config.usdcSac, config.spendingLimitPolicy].map(
      (address) => ({
        address,
        name: 'shop.test',
      }),
    );
    const { login } = await setup(
      () => ({ ...goodRule(key), policies: [SELLER_POLICY] }),
      () => {
        throw new Error('there is no daily limit to read');
      },
      () => new Map(three.map((s) => [s.address, each])),
    );
    key = keyBytes((await login.start('agent', three)).publicKey);
    const finish = () => login.finish({ contractId: WALLET, ruleId: 3 });
    await expect(finish()).rejects.toThrow(/sellers on-chain are not the ones/);
    each = 3_300_000n;
    expect((await finish()).capPerPeriod).toBe(9_900_000n);
  });

  it('without a list, works as before', async () => {
    let key = new Uint8Array(32);
    const { login } = await setup(() => goodRule(key));
    key = keyBytes((await login.start('t')).publicKey);
    expect(await login.finish({ contractId: WALLET, ruleId: 3 })).not.toHaveProperty('sellers');
  });
});

describe('pairing server', () => {
  const PWA = 'https://wallet.example';
  const body = JSON.stringify({ contractId: WALLET, ruleId: 3 });
  const post = (url: string, origin: string, b = body) =>
    fetch(url, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: b,
    });

  it('answers the web app, including the browser pre-check for local programs', async () => {
    const accept = vi.fn((_: unknown) => Promise.resolve(true));
    const s = await startPairingServer(`${PWA}/`, accept);
    try {
      expect(new URL(s.url).hostname).toBe('127.0.0.1');
      const check = await fetch(s.url, { method: 'OPTIONS', headers: { Origin: PWA } });
      expect(check.status).toBe(200);
      expect(check.headers.get('access-control-allow-origin')).toBe(PWA);
      expect(check.headers.get('access-control-allow-private-network')).toBe('true');
      expect((await post(s.url, PWA)).status).toBe(200);
      expect(accept).toHaveBeenCalledWith({ contractId: WALLET, ruleId: 3 });
    } finally {
      s.close();
    }
  });

  it('refuses other sites, junk and oversized bodies; reports a rule that fails the check', async () => {
    const accept = vi.fn((_: unknown) => Promise.resolve(false));
    const s = await startPairingServer(PWA, accept);
    try {
      expect((await post(s.url, 'https://evil.example')).status).toBe(403);
      expect((await post(s.url, PWA, 'junk')).status).toBe(400);
      await expect(post(s.url, PWA, 'x'.repeat(100_000))).rejects.toThrow();
      expect(accept).not.toHaveBeenCalled();
      expect((await post(s.url, PWA)).status).toBe(400);
      expect(accept).toHaveBeenCalledOnce();
    } finally {
      s.close();
    }
  });
});
