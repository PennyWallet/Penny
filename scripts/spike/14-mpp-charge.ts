/**
 * R8.07: pay an MPP charge from the smart account without the parts of @stellar/mpp 0.7.1 that block it.
 * - Messages: the official MPP library `mppx` (challenge, credential, receipt) with @stellar/mpp's charge schema.
 * - Client: the official x402 Stellar client builds and simulates the USDC transfer; the device key signs its
 *   auth entry. MPP pull mode and x402 "exact" carry the same thing: a transfer transaction with a signed entry.
 * - Server: `verify` hands that transaction to our facilitator (D23), which checks it with the official code
 *   and settles it. It must be running: FACILITATOR_URL, default http://localhost:8787/facilitator.
 * Also checks what must be refused: the same credential twice, and one signed for a cheaper price.
 * Run: pnpm --filter @penny/spike exec tsx 14-mpp-charge.ts
 */
import { randomBytes } from 'node:crypto';
import { serve } from '@hono/node-server';
import { charge } from '@stellar/mpp/charge';
import { xdr } from '@stellar/stellar-sdk';
import { HTTPFacilitatorClient } from '@x402/core/server';
import { ExactStellarScheme } from '@x402/stellar/exact/client';
import { Hono } from 'hono';
import { Challenge, Credential, Method, Receipt } from 'mppx';
import { Mppx } from 'mppx/server';
import { Ed25519Signer, KNOWN_AUTH_DIGEST_SCHEMES, signAuthEntryWithSigners } from 'smart-account-kit';
import { evidence, KIT, keypair, loadState, PASSPHRASE, RPC_URL, server, tokenBalance, USDC_SAC, usdc } from './lib/common.js';

const NETWORK = 'stellar:testnet';
const knownScheme = KNOWN_AUTH_DIGEST_SCHEMES[KIT.accountWasmHash];
if (!knownScheme) throw new Error('unknown auth digest scheme for the account WASM');
const digestScheme = knownScheme;
const state = loadState();
const contractId = String(state.contractId);
const ruleId = Number(state.devRuleId);
const merchant = keypair(state, 'merchant').publicKey();
const reader = keypair(state, 'funder').publicKey();
const facilitator = new HTTPFacilitatorClient({ url: process.env.FACILITATOR_URL ?? 'http://localhost:8787/facilitator' });

const requirements = (amount: string, payTo: string, asset: string) => ({
  scheme: 'exact',
  network: NETWORK as `${string}:${string}`,
  asset,
  amount,
  payTo,
  maxTimeoutSeconds: 60,
  extra: { areFeesSponsored: true },
});

let refusal = '';
const method = Method.toServer(charge, {
  defaults: { currency: USDC_SAC, recipient: merchant },
  request: ({ request }) => ({ ...request, methodDetails: { network: NETWORK, feePayer: true, credentialTypes: ['transaction'] } }),
  async verify({ credential }) {
    const { payload, challenge } = credential;
    if (payload.type !== 'transaction') throw new Error('pull mode only');
    const { amount, recipient, currency } = challenge.request;
    const accepted = requirements(amount, recipient, currency);
    const settled = await facilitator.settle({ x402Version: 2, accepted, payload: { transaction: payload.transaction } }, accepted);
    if (!settled.success) {
      refusal = settled.errorReason ?? 'refused';
      throw new Error(refusal);
    }
    return Receipt.from({ method: 'stellar', reference: settled.transaction, status: 'success', timestamp: new Date().toISOString() });
  },
});
const mppx = Mppx.create({ secretKey: randomBytes(32).toString('hex'), realm: 'localhost', methods: [method] });
const app = new Hono();
for (const [path, amount] of [['/cheap', '100000'], ['/answer', '200000']] as const) {
  app.get(path, async (c) => {
    const result = await mppx.charge({ amount, description: `Spike ${path}` })(c.req.raw);
    return result.status === 402 ? result.challenge : result.withReceipt(Response.json({ answer: 'paid' }));
  });
}
const http = serve({ fetch: app.fetch, port: 8798 });
const base = 'http://localhost:8798';

async function pay(challenge: Challenge.Challenge): Promise<string> {
  const { amount, recipient, currency } = challenge.request as { amount: string; recipient: string; currency: string };
  const signer = Ed25519Signer.fromSecret(keypair(state, 'deviceWeb').secret(), KIT.ed25519Verifier);
  const scheme = new ExactStellarScheme(
    {
      address: contractId,
      signAuthEntry: () => Promise.reject(new Error('unexpected')),
      authorizeEntry: async (entry: xdr.SorobanAuthorizationEntry) =>
        signAuthEntryWithSigners(entry, [signer], {
          networkPassphrase: PASSPHRASE,
          authDigestScheme: digestScheme,
          contextRuleIds: [ruleId],
          expiration: (await server.getLatestLedger()).sequence + 12,
        }),
    } as never,
    { url: RPC_URL },
  );
  const built = await scheme.createPaymentPayload(2, requirements(amount, recipient, currency));
  return (built.payload as { transaction: string }).transaction;
}
const credential = (challenge: Challenge.Challenge, transaction: string) =>
  Credential.serialize(Credential.from({ challenge, payload: { type: 'transaction', transaction }, source: `did:pkh:${NETWORK}:${contractId}` }));

try {
  const before = await tokenBalance(USDC_SAC, contractId, reader);
  const challenge = Challenge.fromResponse(await fetch(`${base}/answer`));
  const header = credential(challenge, await pay(challenge));
  const t0 = Date.now();
  const paid = await fetch(`${base}/answer`, { headers: { Authorization: header } });
  const receipt = paid.ok ? Receipt.fromResponse(paid) : undefined;
  const after = await tokenBalance(USDC_SAC, contractId, reader);
  evidence('R8.07', { status: paid.status, tx: receipt?.reference, seconds: (Date.now() - t0) / 1000, before: usdc(before), after: usdc(after), body: (await paid.text()).slice(0, 200), refusal });

  refusal = '';
  const again = await fetch(`${base}/answer`, { headers: { Authorization: header } });
  evidence('R8.07', { check: 'same credential twice', status: again.status, refusal });

  refusal = '';
  const cheap = Challenge.fromResponse(await fetch(`${base}/cheap`));
  const cheapTx = await pay(cheap);
  const onOther = await fetch(`${base}/answer`, { headers: { Authorization: credential(cheap, cheapTx) } });
  const full = Challenge.fromResponse(await fetch(`${base}/answer`));
  const wrongAmount = await fetch(`${base}/answer`, { headers: { Authorization: credential(full, cheapTx) } });
  evidence('R8.07', { check: 'signed for a cheaper price', cheapChallenge: onOther.status, cheapTransaction: wrongAmount.status, refusal, balance: usdc(await tokenBalance(USDC_SAC, contractId, reader)) });
} finally {
  http.close();
}
