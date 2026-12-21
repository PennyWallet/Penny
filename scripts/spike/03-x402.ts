/**
 * R2.05: pay an x402 (v2, exact) endpoint from the smart account, signed only by the device key
 *        through the dev:web rule (spending-limit policy applies). V1 (x402) + fee check (B2).
 * R2.08: save the real 402 and the payment headers.
 * Everything uses the official libraries: @x402/hono middleware, @x402/stellar facilitator/client.
 * The facilitator runs locally with a friendbot-funded key (the hosted one needs no change in code;
 * swap LocalFacilitator for HTTPFacilitatorClient to test it).
 * Run: pnpm --filter @penny/spike exec tsx 03-x402.ts [amountUsd]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { x402Client, x402HTTPClient } from '@x402/core/client';
import { x402Facilitator } from '@x402/core/facilitator';
import type { FacilitatorClient } from '@x402/core/server';
import { paymentMiddleware, x402ResourceServer } from '@x402/hono';
import { createEd25519Signer as x402Ed25519Signer } from '@x402/stellar';
import { ExactStellarScheme as ClientScheme } from '@x402/stellar/exact/client';
import { ExactStellarScheme as FacilitatorScheme } from '@x402/stellar/exact/facilitator';
import { ExactStellarScheme as ServerScheme } from '@x402/stellar/exact/server';
import { Address, xdr } from '@stellar/stellar-sdk';
import { Hono } from 'hono';
import { Ed25519Signer, KNOWN_AUTH_DIGEST_SCHEMES, signAuthEntryWithSigners } from 'smart-account-kit';
import { evidence, KIT, keypair, loadState, NETWORK, PASSPHRASE, RPC_URL, server, spendingLimitData, tokenBalance, USDC_SAC, usdc } from './lib/common.js';

const price = process.argv[2] ?? '0.05';
const state = loadState();
if (!state.contractId || state.devRuleId === undefined) throw new Error('run 02-wallet.ts first');
const contractId = String(state.contractId);
const ruleId = Number(state.devRuleId);
const merchant = keypair(state, 'merchant');
const facilitatorKp = keypair(state, 'facilitator');
const device = keypair(state, 'deviceWeb');
const fixtures = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
mkdirSync(fixtures, { recursive: true });

// --- merchant side: official middleware + local official facilitator ---
// The library default ceiling is 50,000 stroops; a smart-account auth check costs more (B2).
// X402_MAX_FEE lets the spike measure what a hosted facilitator would need to allow.
const maxFee = Number(process.env.X402_MAX_FEE ?? 50_000);
// SPIKE-ONLY EXPERIMENT (X402_ALLOW_POLICY_EVENT=1): the stock facilitator rejects any non-transfer
// contract event, and the spending-limit policy emits `spending_limit_enforced` during __check_auth.
// This wrapper drops exactly that event, from exactly our policy contract, then runs the stock check.
// It exists only to learn whether anything else blocks settlement. Never product code.
type SimEvent = { event: { type: { name: string }; contractId?: unknown; body: { v0: { topics: Array<{ sym?: { toString(): string } }> } } } };
function isOurPolicyEvent(d: SimEvent): boolean {
  if (d.event.type.name !== 'contract') return false;
  if (d.event.body.v0.topics[0]?.sym?.toString() !== 'spending_limit_enforced') return false;
  const id = d.event.contractId as Uint8Array | { toXdr(): Uint8Array } | null | undefined;
  const bytes = id instanceof Uint8Array ? id : id ? Buffer.from(id.toXdr()) : null;
  return bytes ? Address.contract(Buffer.from(bytes).subarray(bytes.length - 32)).toString() === KIT.spendingLimitPolicy : false;
}
const allowPolicyEvent = process.env.X402_ALLOW_POLICY_EVENT === '1';
const facilitatorScheme = new FacilitatorScheme([x402Ed25519Signer(facilitatorKp.secret(), NETWORK)], { maxTransactionFeeStroops: maxFee });
if (allowPolicyEvent) {
  // validateSimulationEvents is private in the typings, so patch the instance rather than subclass.
  const target = facilitatorScheme as unknown as { validateSimulationEvents: (events: SimEvent[], ...rest: unknown[]) => unknown };
  const stock = target.validateSimulationEvents.bind(facilitatorScheme);
  target.validateSimulationEvents = (events, ...rest) => stock(events.filter((d) => !isOurPolicyEvent(d)), ...rest);
}
const facilitator = new x402Facilitator().register(NETWORK, facilitatorScheme);
const localFacilitator: FacilitatorClient = {
  verify: (p, r) => facilitator.verify(p, r),
  settle: (p, r) => facilitator.settle(p, r),
  getSupported: async () => facilitator.getSupported() as never,
};
const resourceServer = new x402ResourceServer(localFacilitator).register(NETWORK, new ServerScheme());
const app = new Hono();
app.use(
  paymentMiddleware(
    { 'GET /article': { accepts: [{ scheme: 'exact', price: `$${price}`, network: NETWORK, payTo: merchant.publicKey() }], description: 'Spike article' } },
    resourceServer,
  ),
);
app.get('/article', (c) => c.json({ article: 'paid content' }));
const port = 8799;
const httpServer = serve({ fetch: app.fetch, port });
const url = `http://localhost:${port}/article`;

try {
  // --- client side: the smart account pays, the device key signs via the dev:web rule ---
  const deviceSigner = Ed25519Signer.fromSecret(device.secret(), KIT.ed25519Verifier);
  const scheme = KNOWN_AUTH_DIGEST_SCHEMES[KIT.accountWasmHash];
  if (!scheme) throw new Error('unknown auth digest scheme for the account WASM');
  let signedFor: { ruleIds: number[]; expiration: number } | null = null;
  const smartAccountSigner = {
    address: contractId,
    signAuthEntry: async () => {
      throw new Error('C-account payer: authorizeEntry is used instead');
    },
    // x402's hook for contract accounts; replaces the SDK's G-account authorizeEntry.
    authorizeEntry: async (entry: xdr.SorobanAuthorizationEntry, _signer: unknown, validUntil: number) => {
      signedFor = { ruleIds: [ruleId], expiration: validUntil };
      return signAuthEntryWithSigners(entry, [deviceSigner], {
        networkPassphrase: PASSPHRASE,
        authDigestScheme: scheme,
        contextRuleIds: [ruleId],
        expiration: validUntil,
      });
    },
  };
  const client = new x402HTTPClient(new x402Client().register('stellar:*', new ClientScheme(smartAccountSigner as never, { url: RPC_URL })));

  const balBefore = await tokenBalance(USDC_SAC, contractId, merchant.publicKey());
  const first = await fetch(url);
  const firstBody = await first.text();
  const firstHeaders = Object.fromEntries(first.headers.entries());
  writeFileSync(join(fixtures, 'x402-v2-402.json'), JSON.stringify({ status: first.status, headers: firstHeaders, body: firstBody }, null, 2));
  evidence('R2.08', { protocol: 'x402', status: first.status, headerNames: Object.keys(firstHeaders) });
  if (first.status !== 402) throw new Error(`expected 402, got ${first.status}`);

  const required = client.getPaymentRequiredResponse((h) => first.headers.get(h), firstBody ? JSON.parse(firstBody) : undefined);
  const payload = await client.createPaymentPayload(required);
  const payHeaders = client.encodePaymentSignatureHeader(payload);
  // B2: what does the facilitator's settle-time simulation cost for a smart-account payer?
  {
    const { TransactionBuilder } = await import('@stellar/stellar-sdk');
    const txXdr = (payload.payload as { transaction: string }).transaction;
    const sim = await server.simulateTransaction(TransactionBuilder.fromXDR(txXdr, PASSPHRASE));
    const ok = 'minResourceFee' in sim;
    const { Address: Addr, scValToNative: toNative } = await import('@stellar/stellar-sdk');
    const events = ((sim as { events?: Array<{ event: { type: { name: string }; contractId?: unknown; body: { v0: { topics: Array<unknown> } } } }> }).events ?? [])
      .filter((d) => d.event.type.name === 'contract')
      .map((d) => {
        const raw = d.event as unknown as { contractId?: Uint8Array | { toXdr(): Uint8Array } | null; body: { v0: { topics: import('@stellar/stellar-sdk').xdr.ScVal[] } } };
        let contract = '?';
        try {
          const id = raw.contractId;
          const bytes = id instanceof Uint8Array ? id : id ? Buffer.from(id.toXdr()) : null;
          if (bytes) contract = Addr.contract(Buffer.from(bytes).subarray(bytes.length - 32)).toString();
        } catch {}
        const topics = raw.body.v0.topics.map((t) => {
          try { return String(toNative(t)); } catch { return '?'; }
        });
        return { contract, topics };
      });
    evidence('R2.05', { simulationContractEvents: events });
    evidence('R2.05', {
      simulation: ok ? 'ok' : 'error',
      minResourceFeeStroops: ok ? (sim as { minResourceFee: string }).minResourceFee : undefined,
      cost: ok ? (sim as { cost?: unknown }).cost : undefined,
      error: ok ? undefined : String((sim as { error?: string }).error).slice(0, 300),
    });
  }
  evidence('R2.08', { protocol: 'x402', retryHeaderNames: Object.keys(payHeaders), signedFor });

  const second = await fetch(url, { headers: payHeaders });
  const secondBody = await second.text();
  const secondHeaders = Object.fromEntries(second.headers.entries());
  writeFileSync(join(fixtures, `x402-v2-paid-${second.status}.json`), JSON.stringify({ status: second.status, headers: secondHeaders, body: secondBody }, null, 2));
  let settle: { success?: boolean; transaction?: string; errorReason?: string } = {};
  try {
    settle = client.getPaymentSettleResponse((h) => second.headers.get(h)) as typeof settle;
  } catch {
    /* no settle header on failure */
  }
  let feeCharged: string | undefined;
  if (settle.transaction) {
    const tx = await server.getTransaction(settle.transaction);
    feeCharged = tx.status === 'SUCCESS' ? String((tx as { feeCharged?: unknown }).feeCharged ?? '') : tx.status;
  }
  const balAfter = await tokenBalance(USDC_SAC, contractId, merchant.publicKey());
  const policy = await spendingLimitData(KIT.spendingLimitPolicy, ruleId, contractId, merchant.publicKey());
  evidence('R2.05', {
    price: `${price} USD`,
    status: second.status,
    body: secondBody.slice(0, 200),
    settled: settle.success ?? false,
    tx: settle.transaction ?? null,
    errorReason: settle.errorReason,
    feeChargedStroops: feeCharged,
    smartAccountBefore: usdc(balBefore),
    smartAccountAfter: usdc(balAfter),
    facilitatorMaxFeeStroops: maxFee,
    facilitator: allowPolicyEvent ? 'SPIKE subclass (policy event allowed)' : 'stock @x402/stellar 2.34.0',
    policyTotalSpent: usdc(policy.cached_total_spent),
    policyHistoryEntries: policy.spending_history.length,
  });
} finally {
  httpServer.close();
}
