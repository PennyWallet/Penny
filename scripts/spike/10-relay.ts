/**
 * R4.07 testnet run: /relay is our own fee sponsor (Decision.md D24). The REAL merchants app runs with a
 * fresh friendbot-funded sponsor; a smart-account-kit configured with ONLY `relayerUrl` (no deployer of
 * ours, so the kit uses its auth-entry deploy route) creates a passkey wallet and then adds a device rule
 * with the passkey, both submitted through /relay. Nothing funds or signs fees for the kit's shared
 * deployer: the sponsor is the transaction source. Keys live in memory; the hub .env is never read.
 * Run: pnpm --filter @penny/spike exec tsx 10-relay.ts
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { serve } from '@hono/node-server';
import { Keypair } from '@stellar/stellar-sdk';
import {
  createCallContractContext,
  createEd25519Signer,
  createSpendingLimitParams,
  LEDGERS_PER_DAY,
  MemoryStorage,
  SmartAccountKit,
} from 'smart-account-kit';
import { parseServerEnv } from '../../apps/merchants/src/env.js';
import { createApp } from '../../apps/merchants/src/server.js';
import { evidence, friendbot, KIT, PASSPHRASE, PWA_ORIGIN, RPC_URL, USDC_SAC } from './lib/common.js';
import { SoftPasskey } from './lib/soft-passkey.js';

const here = dirname(fileURLToPath(import.meta.url));
const example = parseEnv(readFileSync(join(here, '../../.env.example'), 'utf8'));
const sponsor = Keypair.random();
const facilitator = Keypair.random();
await Promise.all([friendbot(sponsor.publicKey()), friendbot(facilitator.publicKey())]);
const env = parseServerEnv({
  ...example,
  PORT: '8797',
  FACILITATOR_SECRET: facilitator.secret(),
  RELAY_SPONSOR_SECRET: sponsor.secret(),
  FAUCET_SECRET: Keypair.random().secret(),
  MERCHANT_ARTICLE_SECRET: Keypair.random().secret(),
  MERCHANT_AI_SECRET: Keypair.random().secret(),
  MERCHANT_FILES_SECRET: Keypair.random().secret(),
});
const http = serve({ fetch: createApp(env).fetch, port: env.port });

try {
  const passkey = new SoftPasskey(PWA_ORIGIN, null);
  const kit = new SmartAccountKit({
    rpcUrl: RPC_URL,
    networkPassphrase: PASSPHRASE,
    accountWasmHash: KIT.accountWasmHash,
    webauthnVerifierAddress: KIT.webauthnVerifier,
    ed25519VerifierAddress: KIT.ed25519Verifier,
    rpId: 'localhost',
    allowedOrigins: [PWA_ORIGIN],
    storage: new MemoryStorage(),
    webAuthn: passkey.api as never,
    horizonUrl: false,
    relayerUrl: `http://localhost:${env.port}/relay`,
  });

  // 1. Deploy through /relay (auth-entry route: {func, auth}).
  const created = await kit.createWallet('Penny relay run', 'relay@penny.test', { autoSubmit: true });
  const submitted = (created as { submitResult?: { success: boolean; hash?: string; error?: { message: string } } }).submitResult;
  evidence('R4.07', {
    step: 'deploy via /relay',
    contractId: created.contractId,
    success: submitted?.success ?? null,
    tx: submitted?.hash ?? null,
    error: submitted?.success === false ? submitted.error?.message : undefined,
  });
  if (!submitted?.success) throw new Error('deploy through /relay failed');

  // 2. A passkey-signed admin change through /relay: add a device rule (5 USDC/day).
  const device = Keypair.random();
  const addTx = await kit.rules.add(
    createCallContractContext(USDC_SAC),
    'dev:relay',
    [createEd25519Signer(KIT.ed25519Verifier, device.rawPublicKey())],
    new Map([[KIT.spendingLimitPolicy, kit.convertPolicyParams('spending_limit', createSpendingLimitParams(50_000_000n, LEDGERS_PER_DAY))]]),
  );
  const added = await kit.signAndSubmitAdmin(addTx);
  evidence('R4.07', {
    step: 'add rule via /relay',
    success: added.success,
    tx: added.success ? added.hash : null,
    error: added.success ? undefined : added.error.message,
    ruleId: (addTx.result as { id?: number } | undefined)?.id ?? null,
  });

  // 3. /health sees the sponsor.
  const health = (await (await fetch(`http://localhost:${env.port}/health`)).json()) as { checks: Record<string, unknown> };
  evidence('R4.07', { step: 'health', relayer: health.checks['relayer'], sponsor: sponsor.publicKey() });
} finally {
  http.close();
}
