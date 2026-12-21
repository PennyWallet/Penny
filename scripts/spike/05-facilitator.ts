/**
 * R4.12 / R2.13 testnet run: settle a smart-account x402 payment through the PRODUCT facilitator
 * (apps/merchants/src/facilitator.ts), with no spike-only patch. Records the settle-time simulation events
 * as a fixture for the facilitator's unit tests.
 * Payer: the spike wallet's dev:web rule (device key). Facilitator: a fresh friendbot-funded key.
 * Run: pnpm --filter @penny/spike exec tsx 05-facilitator.ts [amountUsd]
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { serve } from '@hono/node-server';
import { x402Client, x402HTTPClient } from '@x402/core/client';
import { paymentMiddleware, x402ResourceServer } from '@x402/hono';
import { ExactStellarScheme as ClientScheme } from '@x402/stellar/exact/client';
import { ExactStellarScheme as ServerScheme } from '@x402/stellar/exact/server';
import { Keypair, xdr } from '@stellar/stellar-sdk';
import { Hono } from 'hono';
import { Ed25519Signer, KNOWN_AUTH_DIGEST_SCHEMES, signAuthEntryWithSigners } from 'smart-account-kit';
import { parseServerEnv } from '../../apps/merchants/src/env.js';
import { createFacilitator } from '../../apps/merchants/src/facilitator.js';
import { evidence, friendbot, KIT, keypair, loadState, NETWORK, PASSPHRASE, RPC_URL, spendingLimitData, tokenBalance, USDC_SAC, usdc } from './lib/common.js';

const price = process.argv[2] ?? '0.01';
const here = dirname(fileURLToPath(import.meta.url));
const state = loadState();
if (!state.contractId || state.devRuleId === undefined) throw new Error('run 02-wallet.ts first');
const contractId = String(state.contractId);
const ruleId = Number(state.devRuleId);
const merchant = keypair(state, 'merchant');
const device = keypair(state, 'deviceWeb');

// The product env, built from .env.example plus throwaway keys (the hub .env is never read or written).
const facilitatorKp = Keypair.random();
evidence('R4.12', { facilitator: facilitatorKp.publicKey(), friendbot: await friendbot(facilitatorKp.publicKey()) });
const example = parseEnv(readFileSync(join(here, '../../.env.example'), 'utf8'));
const env = parseServerEnv({
  ...example,
  FACILITATOR_SECRET: facilitatorKp.secret(),
  FAUCET_SECRET: Keypair.random().secret(),
  MERCHANT_ARTICLE_SECRET: Keypair.random().secret(),
  MERCHANT_AI_SECRET: Keypair.random().secret(),
  MERCHANT_FILES_SECRET: Keypair.random().secret(),
});
const { client: facilitatorClient, scheme } = createFacilitator(env);

// Record what the settle-time simulation emitted (before our filter) for the unit-test fixture.
let recorded: string[] = [];
{
  const target = scheme as unknown as { validateSimulationEvents: (events: xdr.DiagnosticEvent[], ...rest: unknown[]) => unknown };
  const product = target.validateSimulationEvents.bind(scheme);
  target.validateSimulationEvents = (events, ...rest) => {
    recorded = events.map((e) => e.toXDR('base64'));
    return product(events, ...rest);
  };
}

const resourceServer = new x402ResourceServer(facilitatorClient).register(NETWORK, new ServerScheme());
const app = new Hono();
app.use(
  paymentMiddleware(
    { 'GET /article': { accepts: [{ scheme: 'exact', price: `$${price}`, network: NETWORK, payTo: merchant.publicKey() }], description: 'R4.12 facilitator run' } },
    resourceServer,
  ),
);
app.get('/article', (c) => c.json({ article: 'paid content' }));
const port = 8798;
const httpServer = serve({ fetch: app.fetch, port });
const url = `http://localhost:${port}/article`;

try {
  const deviceSigner = Ed25519Signer.fromSecret(device.secret(), KIT.ed25519Verifier);
  const digestScheme = KNOWN_AUTH_DIGEST_SCHEMES[KIT.accountWasmHash];
  if (!digestScheme) throw new Error('unknown auth digest scheme for the account WASM');
  const smartAccountSigner = {
    address: contractId,
    signAuthEntry: async () => {
      throw new Error('C-account payer: authorizeEntry is used instead');
    },
    authorizeEntry: async (entry: xdr.SorobanAuthorizationEntry, _signer: unknown, validUntil: number) =>
      signAuthEntryWithSigners(entry, [deviceSigner], {
        networkPassphrase: PASSPHRASE,
        authDigestScheme: digestScheme,
        contextRuleIds: [ruleId],
        expiration: validUntil,
      }),
  };
  const client = new x402HTTPClient(new x402Client().register('stellar:*', new ClientScheme(smartAccountSigner as never, { url: RPC_URL })));

  const before = await tokenBalance(USDC_SAC, contractId, merchant.publicKey());
  const first = await fetch(url);
  const firstBody = await first.text();
  if (first.status !== 402) throw new Error(`expected 402, got ${first.status}`);
  const required = client.getPaymentRequiredResponse((h) => first.headers.get(h), firstBody ? JSON.parse(firstBody) : undefined);
  const payload = await client.createPaymentPayload(required);
  const second = await fetch(url, { headers: client.encodePaymentSignatureHeader(payload) });
  const body = await second.text();
  let settle: { success?: boolean; transaction?: string; errorReason?: string } = {};
  try {
    settle = client.getPaymentSettleResponse((h) => second.headers.get(h)) as typeof settle;
  } catch {
    /* no settle header on failure */
  }
  const after = await tokenBalance(USDC_SAC, contractId, merchant.publicKey());
  const policy = await spendingLimitData(KIT.spendingLimitPolicy, ruleId, contractId, merchant.publicKey());
  evidence('R4.12', {
    facilitator: 'apps/merchants/src/facilitator.ts (official scheme + policy-event tolerance)',
    maxFeeStroops: env.facilitatorMaxFeeStroops,
    price: `${price} USD`,
    status: second.status,
    body: body.slice(0, 120),
    settled: settle.success ?? false,
    tx: settle.transaction ?? null,
    errorReason: settle.errorReason,
    smartAccountBefore: usdc(before),
    smartAccountAfter: usdc(after),
    policyTotalSpent: usdc(policy.cached_total_spent),
    recordedEvents: recorded.length,
  });

  if (settle.success && settle.transaction && recorded.length > 0) {
    const accepted = required.accepts[0];
    const dir = join(here, '../../apps/merchants/test/fixtures');
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      join(dir, 'x402-settle-simulation.json'),
      `${JSON.stringify(
        {
          note: 'Settle-time simulation events of a real smart-account x402 payment (R4.12). Recorded, never hand-edited.',
          recordedAt: new Date().toISOString(),
          network: NETWORK,
          settleTx: settle.transaction,
          spendingLimitPolicy: KIT.spendingLimitPolicy,
          payer: contractId,
          payTo: accepted?.payTo,
          asset: accepted?.asset,
          amount: accepted?.amount,
          events: recorded,
        },
        null,
        2,
      )}\n`,
    );
  }
} finally {
  httpServer.close();
}
