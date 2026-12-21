/**
 * R4.03 / R4.05 testnet run: pay a route on the REAL merchants app (createApp: route, price by USDC
 * contract ID, in-process facilitator) from the smart account, signed only by the device key.
 * The paid merchant's key is the spike merchant (it has a USDC trustline); the facilitator key is fresh.
 * Keys stay in memory; the hub .env is never read or written.
 * Run: pnpm --filter @penny/spike exec tsx 06-article.ts [path]  (default /article/hello-paid-web)
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { serve } from '@hono/node-server';
import { x402Client, x402HTTPClient } from '@x402/core/client';
import { ExactStellarScheme as ClientScheme } from '@x402/stellar/exact/client';
import { Keypair, xdr } from '@stellar/stellar-sdk';
import { Ed25519Signer, KNOWN_AUTH_DIGEST_SCHEMES, signAuthEntryWithSigners } from 'smart-account-kit';
import { parseServerEnv } from '../../apps/merchants/src/env.js';
import { createApp } from '../../apps/merchants/src/server.js';
import { evidence, friendbot, KIT, keypair, loadState, PASSPHRASE, RPC_URL, spendingLimitData, tokenBalance, USDC_SAC, usdc } from './lib/common.js';

const path = process.argv[2] ?? '/article/hello-paid-web';
const task = path.startsWith('/files/') ? 'R4.05' : 'R4.03';
const here = dirname(fileURLToPath(import.meta.url));
const state = loadState();
if (!state.contractId || state.devRuleId === undefined) throw new Error('run 02-wallet.ts first');
const contractId = String(state.contractId);
const ruleId = Number(state.devRuleId);
const merchant = keypair(state, 'merchant');
const device = keypair(state, 'deviceWeb');

const facilitatorKp = Keypair.random();
evidence(task, { facilitator: facilitatorKp.publicKey(), friendbot: await friendbot(facilitatorKp.publicKey()) });
const example = parseEnv(readFileSync(join(here, '../../.env.example'), 'utf8'));
const env = parseServerEnv({
  ...example,
  PORT: '8797',
  FACILITATOR_SECRET: facilitatorKp.secret(),
  FAUCET_SECRET: Keypair.random().secret(),
  MERCHANT_ARTICLE_SECRET: task === 'R4.03' ? merchant.secret() : Keypair.random().secret(),
  MERCHANT_AI_SECRET: Keypair.random().secret(),
  MERCHANT_FILES_SECRET: task === 'R4.05' ? merchant.secret() : Keypair.random().secret(),
});
const httpServer = serve({ fetch: createApp(env).fetch, port: env.port });
const url = `http://localhost:${env.port}${path}`;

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
  evidence(task, {
    route: `GET ${path} (apps/merchants createApp)`,
    asked: required.accepts[0],
    status: second.status,
    contentType: second.headers.get('content-type'),
    title: /<h1>(.*?)<\/h1>/.exec(body)?.[1] ?? null,
    disposition: second.headers.get('content-disposition'),
    bytes: body.length,
    settled: settle.success ?? false,
    tx: settle.transaction ?? null,
    errorReason: settle.errorReason,
    smartAccountBefore: usdc(before),
    smartAccountAfter: usdc(after),
    policyTotalSpent: usdc(policy.cached_total_spent),
  });
} finally {
  httpServer.close();
}
