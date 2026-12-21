/**
 * R5.03 testnet run: core's createPasskeyWallet (the code behind the PWA's /onboard) creates a wallet through
 * the RUNNING demo's /relay (pnpm demo, :8787), then reconnects it from the kit's stored credential.
 * The kit has the same options as createPasskeyKit, except a software passkey and in-memory storage
 * (Node has no WebAuthn or IndexedDB).
 * Run (demo running): pnpm --filter @penny/spike exec tsx 11-onboard.ts
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { MemoryStorage, SmartAccountKit } from 'smart-account-kit';
import type { WalletRecord } from '../../packages/core/src/index.js';
import { createPasskeyWallet, parseConfig, TESTNET_PASSPHRASE } from '../../packages/core/src/index.js';
import { evidence, PWA_ORIGIN } from './lib/common.js';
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
let saved: WalletRecord | undefined;
const store = {
  wallet: {
    get: () => Promise.resolve(saved),
    set: (w: WalletRecord) => {
      saved = w;
      return Promise.resolve();
    },
  },
};
const wallet = createPasskeyWallet({ kit, store, now: () => Date.now() });

const created = await wallet.create('Penny onboarding run');
evidence('R5.03', { step: 'create via core + /relay', contractId: created.wallet.contractId, tx: created.deployTx, relayer: config.relayerUrl });
await kit.disconnect();
const again = await wallet.connect();
evidence('R5.03', { step: 'reconnect from stored credential', contractId: again.contractId, same: again.contractId === created.wallet.contractId, label: again.label });
