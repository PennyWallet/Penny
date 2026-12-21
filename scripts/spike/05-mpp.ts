/**
 * R2.06: pay an MPP charge (pull, server-sponsored) from the smart account. V1 (MPP).
 * Server: the official @stellar/mpp charge server (Mppx.create + stellar.charge, feePayer).
 * Control: the official client paying from a plain G-account must settle (proves the setup).
 * Smart account: same transaction shape as the official sponsored client, but `from` = the
 * C-address and the auth entry signed by the device key through the kit; the credential is
 * built with mppx's own Challenge/Credential helpers (nothing hand-encoded).
 * R2.08: saves the real MPP 402.
 * Run: pnpm --filter @penny/spike exec tsx 05-mpp.ts
 */
import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { ALL_ZEROS } from '@stellar/mpp';
import { Mppx as ClientMppx, stellar as clientStellar } from '@stellar/mpp/charge/client';
import { Mppx, stellar, Store } from '@stellar/mpp/charge/server';
import { Account, Address, BASE_FEE, Contract, nativeToScVal, Operation, rpc, TransactionBuilder } from '@stellar/stellar-sdk';
import { Hono } from 'hono';
import { Challenge, Credential } from 'mppx';
import { Ed25519Signer, KNOWN_AUTH_DIGEST_SCHEMES, signAuthEntryWithSigners } from 'smart-account-kit';
import { evidence, KIT, keypair, loadState, PASSPHRASE, RPC_URL, server, spendingLimitData, tokenBalance, USDC_SAC, usdc } from './lib/common.js';

const digestScheme = KNOWN_AUTH_DIGEST_SCHEMES[KIT.accountWasmHash];
if (!digestScheme) throw new Error('unknown auth digest scheme for the account WASM');
const state = loadState();
const contractId = String(state.contractId);
const ruleId = Number(state.devRuleId);
const merchant = keypair(state, 'merchant');
const mppServer = keypair(state, 'mppServer');
const funder = keypair(state, 'funder');
const fixtures = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
mkdirSync(fixtures, { recursive: true });

const serverLog: string[] = [];
// mppx masks method errors as a generic "verification failed"; record the method's real reason.
function withErrorCapture<T>(method: T): T {
  const m = method as unknown as { verify: (a: unknown) => Promise<unknown> };
  const original = m.verify.bind(m);
  m.verify = async (a: unknown) => {
    try {
      return await original(a);
    } catch (e) {
      serverLog.push(String(e).slice(0, 300));
      throw e;
    }
  };
  return method;
}
// --- official MPP charge server, server-sponsored fees ---
const mppx = Mppx.create({
  secretKey: randomBytes(32).toString('hex'),
  methods: [
    withErrorCapture(stellar.charge({
      recipient: merchant.publicKey(),
      currency: USDC_SAC,
      network: 'stellar:testnet',
      rpcUrl: RPC_URL,
      feePayer: { envelopeSigner: mppServer },
      store: Store.memory(),
      // Capture the server's own verification messages so the rejection reason is evidence, not a guess.
      logger: {
        debug: () => {},
        info: () => {},
        warn: (msg: string, data?: unknown) => serverLog.push(`${msg} ${JSON.stringify(data ?? {})}`.slice(0, 300)),
        error: (msg: string, data?: unknown) => serverLog.push(`${msg} ${JSON.stringify(data ?? {})}`.slice(0, 300)),
      },
    })),
  ],
} as never) as unknown as { charge(o: { amount: string; description: string }): (r: Request) => Promise<{ status: number; challenge: Response; withReceipt(r: Response): Response }> };
const app = new Hono();
app.get('/ai/answer', async (c) => {
  const result = await mppx.charge({ amount: '0.02', description: 'Spike AI answer' })(c.req.raw);
  if (result.status === 402) return result.challenge;
  return result.withReceipt(Response.json({ answer: 'paid answer' }));
});
const port = 8798;
const httpServer = serve({ fetch: app.fetch, port });
const url = `http://localhost:${port}/ai/answer`;

async function snapshot(res: Response, name: string): Promise<string> {
  const body = await res.text();
  writeFileSync(join(fixtures, name), JSON.stringify({ status: res.status, headers: Object.fromEntries(res.headers.entries()), body }, null, 2));
  return body;
}

try {
  // R2.08: the real MPP 402.
  const first = await fetch(url);
  const firstHeaders = Object.fromEntries(first.headers.entries());
  const challengeRes = first.clone();
  await snapshot(first, 'mpp-charge-402.json');
  evidence('R2.08', { protocol: 'mpp', status: first.status, headerNames: Object.keys(firstHeaders) });

  // Control: the official client, paying from a plain G-account (funder holds USDC).
  const gClient = ClientMppx.create({ methods: [clientStellar.charge({ keypair: funder, rpcUrl: RPC_URL })], polyfill: false } as never) as unknown as { fetch: typeof fetch };
  try {
    const control = await gClient.fetch(url);
    const controlBody = await snapshot(control, `mpp-charge-paid-G-${control.status}.json`);
    evidence('R2.06', {
      control: 'official client, G-account payer',
      status: control.status,
      receiptHeader: control.headers.get('payment-receipt') ? 'present' : 'absent',
      body: controlBody.slice(0, 160),
    });
  } catch (e) {
    // X2 go/no-go: the 0.7.1 client was built for SDK 15 (envelope.v1() method accessors).
    evidence('R2.06', { control: 'official client, G-account payer', crashed: String(e).slice(0, 200) });
  }

  // Smart account: build the credential the way the official sponsored client does, from = C-address.
  const challenge = Challenge.fromResponse(challengeRes) as unknown as {
    request: { amount: string; currency: string; recipient: string };
    expires?: string;
  };
  const { amount, currency, recipient } = challenge.request;
  const transferArgs = [new Address(contractId).toScVal(), new Address(recipient).toScVal(), nativeToScVal(BigInt(amount), { type: 'i128' })];
  const placeholder = () => new Account(ALL_ZEROS, '0');
  const draft = new TransactionBuilder(placeholder(), { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
    .addOperation(new Contract(currency).call('transfer', ...transferArgs))
    .setTimeout(180)
    .build();
  const rec = await server.simulateTransaction(draft);
  if (rpc.Api.isSimulationError(rec) || !rec.result) throw new Error(`recording sim failed`);
  const latest = await server.getLatestLedger();
  const signer = Ed25519Signer.fromSecret(keypair(state, 'deviceWeb').secret(), KIT.ed25519Verifier);
  const signed = await Promise.all(
    rec.result.auth.map((entry) =>
      signAuthEntryWithSigners(entry, [signer], {
        networkPassphrase: PASSPHRASE,
        authDigestScheme: digestScheme,
        contextRuleIds: [ruleId],
        expiration: latest.sequence + 60,
      }),
    ),
  );
  const tx = new TransactionBuilder(placeholder(), {
    fee: String(Number(rec.minResourceFee) + Number(BASE_FEE)),
    networkPassphrase: PASSPHRASE,
    sorobanData: rec.transactionData.build(),
  })
    .addOperation(Operation.invokeContractFunction({ contract: currency, function: 'transfer', args: transferArgs, auth: signed }))
    .setTimeout(180)
    .build();
  const balBefore = await tokenBalance(USDC_SAC, contractId, funder.publicKey());
  const authHeader = Credential.serialize({
    challenge: challenge as never,
    payload: { type: 'transaction', transaction: tx.toXDR() },
    source: `did:pkh:stellar:testnet:${contractId}`,
  } as never);
  const paid = await fetch(url, { headers: { Authorization: authHeader } });
  const paidBody = await snapshot(paid, `mpp-charge-paid-C-${paid.status}.json`);
  const balAfter = await tokenBalance(USDC_SAC, contractId, funder.publicKey());
  const policy = await spendingLimitData(KIT.spendingLimitPolicy, ruleId, contractId, funder.publicKey());
  evidence('R2.06', {
    payer: 'smart account (C-address), device key, rule dev:web',
    status: paid.status,
    body: paidBody.slice(0, 300),
    smartAccountBefore: usdc(balBefore),
    smartAccountAfter: usdc(balAfter),
    policyTotalSpent: usdc(policy.cached_total_spent),
    serverLog,
  });
} finally {
  httpServer.close();
}
