/**
 * The CLI's files: private modes, round trips as decimal strings, the supplied secret never written, damaged
 * files refused without echoing them, old receipts dropped (never in-flight or today's), one command at a time.
 *
 * Roadmap: R8.02, R9.60
 */
import { mkdir, mkdtemp, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DEFAULT_SETTINGS, type Receipt } from '@penny/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { configDir, createFileStorage, KEEP_RECEIPTS } from './file-store.js';

const DAY = 86_400_000;
const NOW = 100 * DAY;
let dir: string;
beforeEach(async () => {
  dir = join(await mkdtemp(join(tmpdir(), 'penny-cli-')), 'penny');
});

const receipt = (id: string, over: Partial<Receipt> = {}): Receipt => ({
  id,
  status: 'settled',
  protocol: 'x402',
  origin: 'https://shop.test',
  displayDomain: 'shop.test',
  resourcePath: '/article',
  asset: { code: 'USDC', contract: 'C' },
  amount: 500_000n,
  payTo: 'G',
  deviceId: 'cli-1',
  surface: 'cli',
  createdAt: NOW,
  ...over,
});
const mode = async (path: string) => (await stat(path)).mode & 0o777;

describe('file storage', () => {
  it('keeps both files private and amounts as strings', async () => {
    const s = createFileStorage(dir);
    await s.store.receipts.put(receipt('a', { amount: 12_345_678_901_234n }));
    await s.vault.set('cli-1', 'SECRET');
    expect(await mode(dir)).toBe(0o700);
    expect(await mode(join(dir, 'state.json'))).toBe(0o600);
    expect(await mode(join(dir, 'device.json'))).toBe(0o600);
    const state = await readFile(join(dir, 'state.json'), 'utf8');
    expect(state).toContain('"12345678901234"');
    expect(state).not.toContain('SECRET');
    expect((await createFileStorage(dir).store.receipts.get('a'))?.amount).toBe(
      12_345_678_901_234n,
    );
    expect((await readdir(dir)).filter((f) => f.endsWith('.tmp'))).toEqual([]);
  });

  it('starts empty, with the default settings', async () => {
    const { store, pending } = createFileStorage(dir);
    expect(await store.wallet.get()).toBeUndefined();
    expect(await store.devices.list()).toEqual([]);
    expect(await store.settings.get()).toEqual(DEFAULT_SETTINGS);
    expect(await pending.get()).toBeUndefined();
  });

  it('never writes a secret supplied by the environment', async () => {
    const s = createFileStorage(dir, { secret: 'FROM-ENV' });
    expect(await s.vault.get('anything')).toBe('FROM-ENV');
    await s.vault.remove('anything');
    await expect(stat(join(dir, 'device.json'))).rejects.toThrow();
  });

  describe('with a keychain', () => {
    const fake = (broken = false) => {
      const keys = new Map<string, string>();
      return {
        keys,
        get: (id: string) => Promise.resolve(keys.get(id)),
        set: (id: string, secret: string) =>
          broken ? Promise.reject(new Error('locked')) : Promise.resolve(void keys.set(id, secret)),
        remove: (id: string) => Promise.resolve(void keys.delete(id)),
      };
    };

    it('keeps a new key out of the file', async () => {
      const keychain = fake();
      const s = createFileStorage(dir, { keychain });
      await s.vault.set('cli-1', 'S-NEW');
      await expect(readFile(join(dir, 'device.json'), 'utf8')).rejects.toThrow('ENOENT');
      expect([await s.vault.get('cli-1'), await s.keyPlace('cli-1')]).toEqual([
        'S-NEW',
        'keychain',
      ]);
      await s.vault.remove('cli-1');
      expect(keychain.keys.size).toBe(0);
    });

    it('still uses, and can remove, a key saved in the file before', async () => {
      await createFileStorage(dir).vault.set('cli-old', 'S-OLD');
      const s = createFileStorage(dir, { keychain: fake() });
      expect([await s.vault.get('cli-old'), await s.keyPlace('cli-old')]).toEqual([
        'S-OLD',
        'file',
      ]);
      await s.vault.remove('cli-old');
      expect(await createFileStorage(dir).vault.get('cli-old')).toBeUndefined();
    });

    it('falls back to the file when the keychain is locked, or turned off for new keys', async () => {
      for (const opts of [{ keychain: fake(true) }, { keychain: fake(), newKeysInFile: true }]) {
        const s = createFileStorage(dir, opts);
        await s.vault.set('cli-2', 'S-FILE');
        expect([await s.vault.get('cli-2'), await s.keyPlace('cli-2')]).toEqual(['S-FILE', 'file']);
        expect(opts.keychain.keys.size).toBe(0);
      }
    });
  });

  it('keeps the approved shops, and tells an empty list from no list', async () => {
    const s = createFileStorage(dir);
    expect(await s.shops.get()).toBeUndefined();
    await s.shops.set(['https://shop.test']);
    await s.store.receipts.put(receipt('r1'));
    expect(await createFileStorage(dir).shops.get()).toEqual(['https://shop.test']);
    await s.shops.set([]);
    expect(await createFileStorage(dir).shops.get()).toEqual([]);
    await s.shops.set(undefined);
    expect(await createFileStorage(dir).shops.get()).toBeUndefined();
  });

  it('refuses a damaged file without repeating what is in it', async () => {
    const s = createFileStorage(dir);
    await s.vault.set('cli-1', 'x');
    await writeFile(join(dir, 'device.json'), '{"keys": "TOPSECRET"');
    await expect(s.vault.get('cli-1')).rejects.toThrow(/^(?!.*TOPSECRET).*damaged/);
  });

  it('does not lose writes made at the same time', async () => {
    const s = createFileStorage(dir, { now: () => NOW });
    await Promise.all(Array.from({ length: 20 }, (_, i) => s.store.receipts.put(receipt(`r${i}`))));
    expect(await s.store.receipts.list()).toHaveLength(20);
  });

  it('drops old finished receipts past the limit, never in-flight ones or the last day', async () => {
    const s = createFileStorage(dir, { now: () => NOW });
    await s.store.receipts.put(receipt('seed'));
    const path = join(dir, 'state.json');
    const state = JSON.parse(await readFile(path, 'utf8')) as {
      receipts: Record<string, { [k: string]: unknown }>;
    };
    const seed = state.receipts['seed'] ?? {};
    const add = (id: string, over: object) => (state.receipts[id] = { ...seed, id, ...over });
    for (let i = 0; i < KEEP_RECEIPTS; i++) add(`n${i}`, { createdAt: NOW + 1 });
    add('old', { createdAt: NOW - DAY - 1 });
    add('old-unsure', { createdAt: NOW - DAY - 1, status: 'submitted' });
    add('today', { createdAt: NOW - DAY });
    await writeFile(path, JSON.stringify(state));
    await s.store.receipts.put(receipt('new', { createdAt: NOW + 2 }));
    const ids = new Set((await s.store.receipts.list()).map((r) => r.id));
    expect(ids.has('old')).toBe(false);
    expect(ids.has('old-unsure')).toBe(true);
    expect(ids.has('today')).toBe(true);
  });

  it('clears finished history only', async () => {
    const s = createFileStorage(dir, { now: () => NOW });
    await s.store.receipts.put(receipt('done'));
    await s.store.receipts.put(receipt('sent', { status: 'submitted' }));
    await s.store.receipts.clearHistory();
    expect((await s.store.receipts.list()).map((r) => r.id)).toEqual(['sent']);
  });

  it('clears only up to a cutoff when given one, and failed payments of any age', async () => {
    const s = createFileStorage(dir);
    await s.store.receipts.put(receipt('at', { createdAt: NOW }));
    await s.store.receipts.put(receipt('after', { createdAt: NOW + 1 }));
    await s.store.receipts.put(receipt('failed', { createdAt: NOW + 1, status: 'failed' }));
    await s.store.receipts.clearHistory(NOW);
    expect((await s.store.receipts.list()).map((r) => r.id)).toEqual(['after']);
  });

  it('runs one command at a time, and takes over from one that died', async () => {
    const a = createFileStorage(dir);
    const b = createFileStorage(dir);
    const order: string[] = [];
    const first = a.withLock(async () => {
      order.push('a in');
      await new Promise((r) => setTimeout(r, 150));
      order.push('a out');
    });
    await new Promise((r) => setTimeout(r, 30));
    await Promise.all([first, b.withLock(() => Promise.resolve(void order.push('b')))]);
    expect(order).toEqual(['a in', 'a out', 'b']);

    await writeFile(join(dir, 'lock'), '2147483646'); // no such process
    expect(await b.withLock(() => Promise.resolve('ok'))).toBe('ok');
    await writeFile(join(dir, 'lock'), String(process.pid)); // alive
    await expect(
      createFileStorage(dir, { lockWaitMs: 50 }).withLock(() => Promise.resolve()),
    ).rejects.toThrow(/still running/);
  });

  it('lets only one of many waiting commands take over a dead lock', async () => {
    for (let round = 0; round < 8; round++) {
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, 'lock'), '2147483646'); // no such process
      let inside = 0;
      let most = 0;
      await Promise.all(
        Array.from({ length: 6 }, () =>
          createFileStorage(dir).withLock(async () => {
            most = Math.max(most, ++inside);
            await new Promise((r) => setTimeout(r, 2));
            inside--;
          }),
        ),
      );
      expect(most).toBe(1);
    }
    expect((await readdir(dir)).filter((f) => f.startsWith('lock'))).toEqual([]);
  }, 30_000);

  it('finds its folder', () => {
    expect(configDir({ PENNY_CONFIG_DIR: '/x' })).toBe('/x');
    expect(configDir({ XDG_CONFIG_HOME: '/cfg' })).toBe('/cfg/penny');
    expect(configDir({})).toMatch(/\.config\/penny$/);
  });
});
