/**
 * Pairing, terminal side (ARCHITECTURE.md §6.7): make this device's key, hand its public half to the web app in
 * a link, and accept the wallet only once the chain shows a rule for exactly this key and daily limit.
 * An unfinished pairing is saved, so a script can print the link, exit, and finish later with --wallet/--rule.
 *
 * Roadmap: R8.02, R9.61 · Req: L2
 */
import {
  DEFAULTS,
  parseAmount,
  PennyError,
  serializeAmount,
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

const callbackSchema = z.object({ contractId: z.string(), ruleId: z.number() });

export function createLogin({ config, platform, penny, storage, newId }: LoginDeps) {
  return {
    async start(label: string): Promise<PendingPairing> {
      const old = await storage.pending.get();
      if (old !== undefined) await platform.keyStore.remove(old.deviceId);
      const deviceId = `cli-${newId()}`;
      const { publicKey } = await platform.keyStore.generate(deviceId);
      const pending = {
        deviceId,
        publicKey,
        label,
        capUsdc: serializeAmount(DEFAULTS.cliCapPerDay),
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
      const parsed = callbackSchema.safeParse(input);
      const dailyLimit = parseAmount(pending.capUsdc);
      const check = await penny.pairing.verify(input, pending.publicKey, dailyLimit);
      if (!parsed.success || !check.ok)
        throw new PennyError(
          'INVALID_REQUEST',
          `That wallet and rule don't match this device: ${check.ok ? 'malformed answer' : check.reason}`,
        );
      const { contractId, ruleId } = parsed.data;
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
        capPerPeriod: dailyLimit,
        periodSeconds: 86_400,
        siteBudgetPerDay: DEFAULTS.siteBudgetPerDay,
        revoked: false,
        createdAt: now,
      };
      await platform.store.devices.put(device);
      await storage.pending.set(undefined);
      return device;
    },
  };
}
