/**
 * The CLI's storage: two files in ~/.config/penny (0700), both 0600 and written atomically.
 * - state.json: wallet, devices, receipts, site rules, settings, approved shops and an unfinished
 *   pairing.
 * - device.json: the device's secret key, where there is no keychain (keychain.ts). Not written when
 *   PENNY_DEVICE_SECRET supplies it.
 * `withLock` lets one command at a time pay or pair, so scripts running side by side can't overwrite each
 * other's receipts or each count the same remaining budget.
 *
 * Roadmap: R8.02, R9.85 · Design: ARCHITECTURE.md §7.2, §8.3
 */
import { randomUUID } from 'node:crypto';
import { chmod, mkdir, open, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import {
  DEFAULT_SETTINGS,
  IN_FLIGHT_STATUSES,
  PennyError,
  sellersSchema,
  storeRows,
  type Receipt,
  type SecretVault,
  type Store,
} from '@penny/core';
import { z } from 'zod';
import type { ApprovedShops } from './shops.js';

const DAY_MS = 86_400_000;
/** Finished payments kept beyond the last day (which the per-site budget is counted from). */
export const KEEP_RECEIPTS = 1_000;
const LOCK_WAIT_MS = 60_000;

const pendingSchema = z.object({
  deviceId: z.string(),
  publicKey: z.string(),
  label: z.string(),
  capUsdc: z.string(),
  /** The only sellers it asked to pay. Missing means any. */
  sellers: sellersSchema.optional(),
});
/** A pairing the user hasn't approved yet. */
export type PendingPairing = z.infer<typeof pendingSchema>;

const row = z.record(z.string(), z.unknown());
const stateSchema = z.object({
  version: z.literal(1),
  pending: pendingSchema.optional(),
  wallet: row.optional(),
  settings: row.optional(),
  /** Missing means the list is off; empty means no shop may be paid. */
  shops: z.array(z.string()).optional(),
  devices: z.record(z.string(), row).default({}),
  receipts: z.record(z.string(), row).default({}),
  siteRules: z.record(z.string(), row).default({}),
});
type State = z.infer<typeof stateSchema>;
const secretsSchema = z.object({ version: z.literal(1), keys: z.record(z.string(), z.string()) });

export function configDir(env: NodeJS.ProcessEnv): string {
  if (env['PENNY_CONFIG_DIR']) return env['PENNY_CONFIG_DIR'];
  return join(env['XDG_CONFIG_HOME'] || join(homedir(), '.config'), 'penny');
}

const isCode = (e: unknown, code: string): boolean =>
  e instanceof Error && (e as NodeJS.ErrnoException).code === code;

const without = <T>(o: Record<string, T>, drop: (key: string, value: T) => boolean) =>
  Object.fromEntries(Object.entries(o).filter(([k, v]) => !drop(k, v)));

/** A JSON file, checked on read and replaced whole on write. Calls run one after another. */
function jsonFile<T>(dir: string, name: string, schema: z.ZodType<T>, empty: () => T) {
  const path = join(dir, name);
  let last: Promise<unknown> = Promise.resolve();
  const read = async (): Promise<T> => {
    let text: string;
    try {
      text = await readFile(path, 'utf8');
    } catch (e) {
      if (isCode(e, 'ENOENT')) return empty();
      throw e;
    }
    try {
      return schema.parse(JSON.parse(text));
    } catch {
      // Never print the contents: device.json holds the key.
      throw new PennyError('INVALID_REQUEST', `${path} is damaged. Move it away and pair again.`);
    }
  };
  return {
    read: () => last.then(read),
    update(change: (v: T) => void): Promise<void> {
      const run = last.then(async () => {
        const value = await read();
        change(value);
        await mkdir(dir, { recursive: true, mode: 0o700 });
        const temp = `${path}.${randomUUID()}.tmp`;
        await writeFile(temp, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
        await chmod(temp, 0o600);
        await rename(temp, path);
      });
      last = run.catch(() => undefined);
      return run;
    },
  };
}

export interface FileStorage {
  store: Store;
  vault: SecretVault;
  /** Where a device's key is, to tell its owner. */
  keyPlace(deviceId: string): Promise<'environment' | 'keychain' | 'file'>;
  pending: {
    get(): Promise<PendingPairing | undefined>;
    set(p: PendingPairing | undefined): Promise<void>;
  };
  shops: {
    get(): Promise<ApprovedShops>;
    set(shops: ApprovedShops): Promise<void>;
  };
  withLock<T>(work: () => Promise<T>): Promise<T>;
}

export function createFileStorage(
  dir: string,
  opts: {
    secret?: string | undefined;
    /** Read whenever there is one, so turning it off for new keys never loses an old one. */
    keychain?: SecretVault | undefined;
    newKeysInFile?: boolean;
    now?: () => number;
    lockWaitMs?: number;
  } = {},
): FileStorage {
  const now = opts.now ?? Date.now;
  const state = jsonFile<State>(dir, 'state.json', stateSchema, () => ({
    version: 1,
    devices: {},
    receipts: {},
    siteRules: {},
  }));
  const secrets = jsonFile(dir, 'device.json', secretsSchema, () => ({
    version: 1 as const,
    keys: {} as Record<string, string>,
  }));
  const inFlight = (r: Receipt) => (IN_FLIGHT_STATUSES as readonly string[]).includes(r.status);
  const receipts = async (): Promise<Receipt[]> =>
    Object.values((await state.read()).receipts)
      .map(storeRows.receipt.fromRow)
      .sort((a, b) => b.createdAt - a.createdAt);

  const store: Store = {
    receipts: {
      put: (r) => {
        const saved = storeRows.receipt.toRow(r);
        return state.update((s) => {
          s.receipts[r.id] = saved;
          const all = Object.values(s.receipts)
            .map(storeRows.receipt.fromRow)
            .sort((a, b) => b.createdAt - a.createdAt);
          const expired = new Set(
            all
              .slice(KEEP_RECEIPTS)
              .filter((old) => !inFlight(old) && now() - old.createdAt > DAY_MS)
              .map((old) => old.id),
          );
          s.receipts = without(s.receipts, (id) => expired.has(id));
        });
      },
      async get(id) {
        const r = (await state.read()).receipts[id];
        return r === undefined ? undefined : storeRows.receipt.fromRow(r);
      },
      async list(o = {}) {
        const all = await receipts();
        const mine = o.origin === undefined ? all : all.filter((r) => r.origin === o.origin);
        return mine.slice(0, o.limit ?? mine.length);
      },
      inFlight: async () => (await receipts()).filter(inFlight).reverse(),
      clearHistory: (before = Infinity) =>
        state.update((s) => {
          s.receipts = without(s.receipts, (_, row) => {
            const r = storeRows.receipt.fromRow(row);
            return !inFlight(r) && (r.status === 'failed' || r.createdAt <= before);
          });
        }),
    },
    devices: {
      put: (d) => state.update((s) => void (s.devices[d.id] = storeRows.device.toRow(d))),
      list: async () => Object.values((await state.read()).devices).map(storeRows.device.fromRow),
    },
    wallet: {
      async get() {
        const w = (await state.read()).wallet;
        return w === undefined ? undefined : storeRows.wallet.fromRow(w);
      },
      set: (w) => state.update((s) => void (s.wallet = storeRows.wallet.toRow(w))),
    },
    settings: {
      async get() {
        const v = (await state.read()).settings;
        return v === undefined ? { ...DEFAULT_SETTINGS } : storeRows.settings.fromRow(v);
      },
      set: (v) => state.update((s) => void (s.settings = storeRows.settings.toRow(v))),
    },
    siteRules: {
      async get(origin) {
        const r = (await state.read()).siteRules[origin];
        return r === undefined ? undefined : storeRows.siteRule.fromRow(r);
      },
      put: (r) => state.update((s) => void (s.siteRules[r.origin] = storeRows.siteRule.toRow(r))),
      list: async () =>
        Object.values((await state.read()).siteRules).map(storeRows.siteRule.fromRow),
    },
  };

  const lockPath = join(dir, 'lock');
  const holderIsGone = async (): Promise<boolean> => {
    try {
      const pid = Number(await readFile(lockPath, 'utf8'));
      if (!Number.isInteger(pid) || pid <= 0) return false; // being written right now
      process.kill(pid, 0);
      return false;
    } catch (e) {
      // ESRCH: that process has ended. (EPERM means it lives but belongs to someone else.)
      return isCode(e, 'ESRCH');
    }
  };
  /**
   * Removes a dead command's lock. Two waiting commands can both find it dead, and the slower one would then
   * delete the lock the faster one had just taken, so only one may clear at a time, and it looks again first.
   */
  const clearDeadLock = async (): Promise<boolean> => {
    const guard = `${lockPath}.clearing`;
    try {
      await (await open(guard, 'wx', 0o600)).close();
    } catch (e) {
      if (isCode(e, 'EEXIST')) return false;
      throw e;
    }
    try {
      if (!(await holderIsGone())) return false;
      await rm(lockPath, { force: true });
      return true;
    } finally {
      await rm(guard, { force: true });
    }
  };

  return {
    store,
    vault: {
      // The file first: a terminal paired before the keychain keeps its key there until it is paired again.
      get: async (id) =>
        opts.secret ?? (await secrets.read()).keys[id] ?? (await opts.keychain?.get(id)),
      async set(id, secret) {
        if (opts.keychain !== undefined && opts.newKeysInFile !== true) {
          try {
            return await opts.keychain.set(id, secret);
          } catch {
            // No usable keychain, over ssh for example: the file works everywhere, and login says where the key is.
          }
        }
        await secrets.update((s) => void (s.keys[id] = secret));
      },
      async remove(id) {
        if (opts.secret !== undefined) return;
        if ((await secrets.read()).keys[id] === undefined) return opts.keychain?.remove(id);
        await secrets.update((s) => void (s.keys = without(s.keys, (k) => k === id)));
      },
    },
    async keyPlace(id) {
      if (opts.secret !== undefined) return 'environment';
      const inFile = (await secrets.read()).keys[id] !== undefined;
      return inFile || opts.keychain === undefined ? 'file' : 'keychain';
    },
    pending: {
      get: async () => (await state.read()).pending,
      set: (p) =>
        state.update((s) => {
          if (p === undefined) delete s.pending;
          else s.pending = p;
        }),
    },
    shops: {
      get: async () => (await state.read()).shops,
      set: (shops) =>
        state.update((s) => {
          if (shops === undefined) delete s.shops;
          else s.shops = [...shops];
        }),
    },
    async withLock(work) {
      await mkdir(dir, { recursive: true, mode: 0o700 });
      const deadline = Date.now() + (opts.lockWaitMs ?? LOCK_WAIT_MS);
      for (;;) {
        try {
          const file = await open(lockPath, 'wx', 0o600);
          await file.writeFile(String(process.pid));
          await file.close();
          break;
        } catch (e) {
          if (!isCode(e, 'EEXIST')) throw e;
        }
        if ((await holderIsGone()) && (await clearDeadLock())) continue;
        if (Date.now() > deadline)
          throw new PennyError(
            'INVALID_REQUEST',
            `Another stellar-pay command is still running. If none is, delete ${lockPath} and ${lockPath}.clearing`,
          );
        await new Promise((r) => setTimeout(r, 100));
      }
      try {
        return await work();
      } finally {
        await rm(lockPath, { force: true });
      }
    },
  };
}
