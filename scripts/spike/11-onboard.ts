/**
 * R5.03/R5.04 testnet run: core's createPasskeyWallet (the code behind the PWA's /onboard) creates a wallet
 * through the RUNNING demo's /relay (pnpm demo, :8787), reconnects it from the kit's stored credential, then
 * adds the web device rule (5 USDC/day) with a key from core's own key store, and reads the policy back.
 * The kit has the same options as createPasskeyKit, except a software passkey and in-memory storage
 * (Node has no WebAuthn or IndexedDB).
 * Run (demo running): pnpm --filter @penny/spike exec tsx 11-onboard.ts
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { MemoryStorage, SmartAccountKit } from 'smart-account-kit';
import type { WalletRecord } from '../../packages/core/src/index.js';
import {
  createDexieKeyStore,
  createPasskeyWallet,
  DEFAULTS,
  parseConfig,
  PennyDb,
  TESTNET_PASSPHRASE,
} from '../../packages/core/src/index.js';
import type { DeviceKey } from '../../packages/core/src/index.js';
import { evidence, PWA_ORIGIN, spendingLimitData, usdc } from './lib/common.js';
import { SoftPasskey } from './lib/soft-passkey.js';

const here = dirname(fileURLToPath(import.meta.url));
const config = parseConfig(parseEnv(readFileSync(join(here, '../../.env.example'), 'utf8')));
const passkey = new SoftPasskey(PWA_ORIGIN, null);
const kit = new SmartAccountKit({
  rpcUrl: config.rpcUrl,
  networkPassphrase: TESTNET_PASSPHRASE,
  accountWasmHash: config.accountWasmHash,
  webauthnVerifierAddress: config.webauthnVerifier,
  rpId: 'localhost',
  rpName: 'Penny',
  allowedOrigins: [PWA_ORIGIN],
  storage: new MemoryStorage(),
  relayerUrl: config.relayerUrl,
  horizonUrl: false,
  indexerUrl: false,
  webAuthn: passkey.api as never,
});
const requireFromCore = createRequire(join(here, '../../packages/core/package.json'));
const fakeIdb = (await import(requireFromCore.resolve('fake-indexeddb'))) as {
  IDBFactory: new () => IDBFactory;
  IDBKeyRange: typeof IDBKeyRange;
};
const db = new PennyDb(`penny-r504-${Date.now()}`, { indexedDB: new fakeIdb.IDBFactory(), IDBKeyRange: fakeIdb.IDBKeyRange });
const devices: DeviceKey[] = [];
let saved: WalletRecord | undefined;
const store = {
  devices: {
    put: (d: DeviceKey) => {
      devices.push(d);
      return Promise.resolve();
    },
    list: () => Promise.resolve(devices),
  },
  wallet: {
    get: () => Promise.resolve(saved),
    set: (w: WalletRecord) => {
      saved = w;
      return Promise.resolve();
    },
  },
};
const wallet = createPasskeyWallet({ kit, store, keyStore: createDexieKeyStore(db), config, now: () => Date.now() });

const created = await wallet.create('Penny onboarding run');
evidence('R5.03', { step: 'create via core + /relay', contractId: created.wallet.contractId, tx: created.deployTx, relayer: config.relayerUrl });
await kit.disconnect();
const again = await wallet.connect();
evidence('R5.03', { step: 'reconnect from stored credential', contractId: again.contractId, same: again.contractId === created.wallet.contractId, label: again.label });

const { device, tx } = await wallet.addDevice({ surface: 'web', label: 'This browser', capPerPeriod: DEFAULTS.webCapPerDay });
const policy = await spendingLimitData(config.spendingLimitPolicy, device.contextRuleId, again.contractId, 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5');
evidence('R5.04', {
  step: 'web device rule via core addDevice + /relay (verified on-chain by the pairing check)',
  ruleName: `dev:${device.id}`,
  ruleId: device.contextRuleId,
  tx,
  onChainLimit: usdc(policy.spending_limit),
  periodLedgers: policy.period_ledgers,
});
