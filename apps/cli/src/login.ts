/**
 * Pairing, terminal side (ARCHITECTURE.md §6.7): make this device's key, hand its public half to the web app in
 * a link, and accept the wallet only once the chain shows a rule for exactly this key, daily limit and, if asked
 * for, approved sellers.
 * An unfinished pairing is saved, so a script can print the link, exit, and finish later with --wallet/--rule.
 *
 * Roadmap: R8.02, R9.61, R8.01 · Req: L2, L8
 */
import {
  DEFAULTS,
  parseAmount,
  PennyError,
  sellerShare,
  serializeAmount,
  type ApprovedSeller,
  type DeviceKey,
  type Penny,
  type PennyConfig,
  type Platform,
} from '@penny/core';
import { z } from 'zod';
import type { FileStorage, PendingPairing } from './file-store.js';

export interface LoginDeps {
  config: PennyConfig;
  platform: Platform;
  penny: Pick<Penny, 'pairing'>;
  storage: Pick<FileStorage, 'pending'>;
  newId(): string;
}

/** `verifyPairing`'s reasons for a rule an older web app made: no seller list (before D47), or two limits (D48). */
const NO_SELLER_LIST = /did not limit this device to the sellers/;
const OLD_LIMITS = /added another limit/;

const callbackSchema = z.object({ contractId: z.string(), ruleId: z.number() });

export function createLogin({ config, platform, penny, storage, newId }: LoginDeps) {
  return {
    /** `sellers`: the only ones this terminal may pay. Undefined for any. */
    async start(label: string, sellers?: ApprovedSeller[]): Promise<PendingPairing> {
      const old = await storage.pending.get();
      if (old !== undefined) await platform.keyStore.remove(old.deviceId);
      const deviceId = `cli-${newId()}`;
      const { publicKey } = await platform.keyStore.generate(deviceId);
      const pending = {
        deviceId,
        publicKey,
        label,
        capUsdc: serializeAmount(DEFAULTS.cliCapPerDay),
        ...(sellers === undefined ? {} : { sellers }),
      };
      await storage.pending.set(pending);
      return pending;
    },

    link: (p: PendingPairing, callback?: string): string =>
      penny.pairing.approveUrl({
        publicKey: p.publicKey,
        label: p.label,
        surface: 'cli',
        capUsdc: p.capUsdc,
        ...(p.sellers === undefined ? {} : { sellers: p.sellers }),
        ...(callback === undefined ? {} : { callback }),
      }),

    /** Checks the web app's answer on-chain, then saves the wallet and device. Throws if it doesn't hold up. */
    async finish(input: unknown): Promise<DeviceKey> {
      const pending = await storage.pending.get();
      if (pending === undefined)
        throw new PennyError(
          'INVALID_REQUEST',
          'No pairing is waiting. Start again with login, without --wallet and --rule',
        );
      const mismatch = (why: string) =>
        new PennyError('INVALID_REQUEST', `That wallet and rule don't match this device: ${why}`);
      const parsed = callbackSchema.safeParse(input);
      if (!parsed.success) throw mismatch('malformed answer');
      const { contractId, ruleId } = parsed.data;
      const dailyLimit = parseAmount(pending.capUsdc);
      const count = pending.sellers?.length;
      const total =
        count === undefined ? dailyLimit : sellerShare(dailyLimit, count) * BigInt(count);
      const check = await penny.pairing.verify(
        input,
        pending.publicKey,
        dailyLimit,
        pending.sellers,
      );
      if (!check.ok) {
        const wrong = NO_SELLER_LIST.test(check.reason)
          ? 'would let this terminal pay anyone'
          : OLD_LIMITS.test(check.reason)
            ? "has an older kind of limit, which most shops don't accept"
            : undefined;
        if (wrong === undefined) throw mismatch(check.reason);
        throw new PennyError(
          'INVALID_REQUEST',
          `Rule ${ruleId} ${wrong}, so it wasn't used. Your browser probably showed an older copy of the web app. Reload it, revoke rule ${ruleId} under Devices, then open the same link again and approve it only if the page lists the sellers.`,
        );
      }
      const now = platform.now();
      for (const d of await platform.store.devices.list()) {
        if (d.revoked) continue;
        await platform.store.devices.put({ ...d, revoked: true });
        await platform.keyStore.remove(d.id);
      }
      await platform.store.wallet.set({
        contractId,
        network: config.network,
        label: 'Penny wallet',
        createdAt: now,
      });
      const device: DeviceKey = {
        id: pending.deviceId,
        walletId: contractId,
        contextRuleId: ruleId,
        publicKey: pending.publicKey,
        surface: 'cli',
        label: pending.label,
        capPerPeriod: total,
        periodSeconds: 86_400,
        siteBudgetPerDay: DEFAULTS.siteBudgetPerDay,
        ...(pending.sellers === undefined ? {} : { sellers: pending.sellers }),
        revoked: false,
        createdAt: now,
      };
      await platform.store.devices.put(device);
      await storage.pending.set(undefined);
      return device;
    },
  };
}
