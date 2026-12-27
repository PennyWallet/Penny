/**
 * Testnet proof of the per-seller budget policy (`contracts/site-budget`, R8.01, L8) on a real OpenZeppelin
 * smart account, through Penny's normal payment pipeline and the demo's shops. Needs `pnpm demo` running.
 *
 * 1. Deploy the policy (a new friendbot account pays, and pays its rent)
 * 2. Create a wallet and a device, fund it, and attach the policy with the passkey: only the article seller is
 *    approved, for 0.08 USDC a day
 * 3. Pay the article (0.05)                       → paid
 * 4. Pay the file shop, which isn't approved      → refused on-chain
 * 5. Pay the article again (0.10 > 0.08)          → refused on-chain
 * 6. The passkey raises the budget to 0.10, and the article is paid again
 * 7. A payment signed while a seller was approved is sent after the passkey blocked it → a failed transaction
 *    anyone can look up, whose record names the policy's error
 *
 * Penny's own checks allow every payment here (its caps are far higher), so each refusal is the chain's.
 *
 * Usage: pnpm --filter @penny/scripts exec tsx site-budget.ts --wasm <file> [--env <file>]
 */
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, parseEnv } from 'node:util';
import {
  createDexieKeyStore,
  createDexieStore,
  createKitStorage,
  createPasskeyKit,
  createPasskeyWallet,
  createPenny,
  parseConfig,
  PennyDb,
  PennyError,
  rpcChainIo,
  type Approver,
  type Platform,
} from '@penny/core';
import {
  Address,
  Contract,
  Keypair,
  nativeToScVal,
  Networks,
  Operation,
  rpc,
  scValToNative,
  SorobanDataBuilder,
  TransactionBuilder,
  xdr,
} from '@stellar/stellar-sdk';
import { z } from 'zod';
import { SoftPasskey } from './lib/soft-passkey.js';

const HUB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FRIENDBOT = 'https://friendbot.stellar.org';
const ARTICLE = '/article/hello-paid-web'; // 0.05
const FILE = '/files/paid-web-sample.csv'; // 0.25, another seller
const DAY_LEDGERS = 17_280;
/** What the account answers when any policy refuses; the policy's own code is only in a transaction's record. */
const REFUSED = 'Error(Auth, InvalidAction)';
const SELLER_NOT_APPROVED = 4306;

const { values: args } = parseArgs({
  options: { env: { type: 'string' }, wasm: { type: 'string' } },
});

let failed = false;
function record(step: string, ok: boolean, detail: string): void {
  failed ||= !ok;
  console.log(`${ok ? '✓' : '✗'} ${step}: ${detail}`);
}
/** Same, for a step the rest depends on. */
function need(step: string, ok: boolean, detail: string): void {
  record(step, ok, detail);
  if (!ok) throw new Error(`${step} failed`);
}

const i128 = (n: bigint): xdr.ScVal => nativeToScVal(n, { type: 'i128' });
const u32 = (n: number): xdr.ScVal => nativeToScVal(n, { type: 'u32' });
const address = (a: string): xdr.ScVal => new Address(a).toScVal();
const entry = (key: xdr.ScVal, val: xdr.ScVal) => new xdr.ScMapEntry({ key, val });
const field = (name: string, val: xdr.ScVal) => entry(nativeToScVal(name, { type: 'symbol' }), val);

/** `SiteBudgetParams` with one approved seller; everyone else is refused. */
function onlySeller(seller: string, limit: bigint): xdr.ScVal {
  return xdr.ScVal.scvMap([
    field('default_limit', i128(0n)),
    field('period_ledgers', u32(DAY_LEDGERS)),
    field('sellers', xdr.ScVal.scvMap([entry(address(seller), i128(limit))])),
  ]);
}

/** Every message in the error chain: core keeps the chain's own error as the cause. */
function causes(e: unknown): string {
  let text = '';
  for (let c: unknown = e, i = 0; c instanceof Error && i < 6; c = c.cause, i++) {
    text += ` ${c.message}`;
  }
  return text;
}

async function nodePlatform(): Promise<Platform> {
  // fake-indexeddb is core's own test dependency; resolved from there so scripts/ adds no dependency.
  const fromCore = createRequire(join(HUB, 'packages/core/package.json'));
  const idb = (await import(fromCore.resolve('fake-indexeddb'))) as {
    IDBFactory: new () => unknown;
    IDBKeyRange: unknown;
  };
  const db = new PennyDb(`penny-site-budget-${Date.now()}`, {
    indexedDB: new idb.IDBFactory(),
    IDBKeyRange: idb.IDBKeyRange,
  } as ConstructorParameters<typeof PennyDb>[1]);
  return {
    store: createDexieStore(db),
    keyStore: createDexieKeyStore(db),
    logger: { info: () => undefined, warn: () => undefined, error: () => undefined },
    now: () => Date.now(),
    openUrl: () => undefined,
    fetch: (input, init) => fetch(input, init),
  };
}

const PaymentRequired = z.object({
  accepts: z.array(z.object({ payTo: z.string() })).min(1),
});
const PaymentSignature = z.object({ payload: z.object({ transaction: z.string() }) });
const fromBase64Json = (text: string): unknown =>
  JSON.parse(Buffer.from(text, 'base64').toString('utf8'));

async function main(): Promise<void> {
  const envPath = resolve(args.env ?? join(HUB, '.env'));
  if (args.wasm === undefined || !existsSync(envPath)) {
    throw new Error('Usage: site-budget.ts --wasm <file> [--env <file>], after `pnpm run setup`.');
  }
  const wasmPath = args.wasm;
  const config = parseConfig(parseEnv(readFileSync(envPath, 'utf8')));
  const server = new rpc.Server(config.rpcUrl);
  const shop = (path: string) => new URL(path, config.merchantsOrigin).toString();
  const sellerOf = async (path: string): Promise<string> => {
    const header = (await fetch(shop(path))).headers.get('PAYMENT-REQUIRED') ?? '';
    const [first] = PaymentRequired.parse(fromBase64Json(header)).accepts;
    if (first === undefined) throw new Error(`${path} names no seller`);
    return first.payTo;
  };

  // 1. Deploy, from an account made for this run.
  const deployer = Keypair.random();
  const funded = await fetch(`${FRIENDBOT}?addr=${deployer.publicKey()}`);
  if (!funded.ok) throw new Error(`friendbot: ${funded.status}`);
  const send = async (
    op: xdr.Operation,
    sorobanData?: xdr.SorobanTransactionData,
  ): Promise<rpc.Api.GetSuccessfulTransactionResponse> => {
    const draft = new TransactionBuilder(await server.getAccount(deployer.publicKey()), {
      fee: '1000000',
      networkPassphrase: Networks.TESTNET,
      ...(sorobanData && { sorobanData }),
    })
      .addOperation(op)
      .setTimeout(60)
      .build();
    const tx = await server.prepareTransaction(draft);
    tx.sign(deployer);
    const sent = await server.sendTransaction(tx);
    const done = await server.pollTransaction(sent.hash, { attempts: 30 });
    if (done.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
      throw new Error(`transaction ${sent.hash}: ${done.status}`);
    }
    return done;
  };
  const deploy = async (): Promise<string> => {
    const uploaded = await send(Operation.uploadContractWasm({ wasm: readFileSync(wasmPath) }));
    const hash: unknown = uploaded.returnValue ? scValToNative(uploaded.returnValue) : undefined;
    if (!(hash instanceof Uint8Array)) throw new Error('upload returned no hash');
    const created = await send(
      Operation.createCustomContract({
        address: new Address(deployer.publicKey()),
        wasmHash: hash,
      }),
    );
    const id = created.returnValue ? String(scValToNative(created.returnValue)) : '';
    need(
      'deploy policy',
      id.startsWith('C'),
      `${id} · wasm ${Buffer.from(hash).toString('hex')} · tx ${created.txHash}`,
    );
    // The contract never pays its own rent, so the deployer does: its instance and its code, for 30 days.
    const keep = new SorobanDataBuilder()
      .setReadOnly([
        new Contract(id).getFootprint(),
        xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash })),
      ])
      .build();
    const extended = await send(Operation.extendFootprintTtl({ extendTo: 30 * DAY_LEDGERS }), keep);
    record('pay its rent for 30 days', true, `tx ${extended.txHash}`);
    return id;
  };

  // 2. Wallet, device, funds, then the policy on the device's rule.
  const platform = await nodePlatform();
  const passkey = new SoftPasskey(config.pwaOrigin, null);
  const kitStorage = createKitStorage({ inMemory: true });
  const kit = createPasskeyKit(config, {
    rpId: new URL(config.pwaOrigin).hostname,
    origin: config.pwaOrigin,
    testAuthenticator: passkey.api as never,
    storage: kitStorage,
  });
  const wallet = createPasskeyWallet({
    kit,
    kitStorage,
    store: platform.store,
    keyStore: platform.keyStore,
    config,
    now: () => Date.now(),
  });
  const makeWallet = async () => {
    const { contractId } = (await wallet.create('site budget proof')).wallet;
    const { device } = await wallet.addDevice({
      surface: 'web',
      label: 'site budget device',
      capPerPeriod: 50_000_000n,
    });
    const faucet = await fetch(shop('/faucet'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ wallet: contractId }),
    });
    if (!faucet.ok) throw new Error(`faucet: ${faucet.status}`);
    return { contractId, device };
  };
  const [policy, { contractId, device }, article, files] = await Promise.all([
    deploy(),
    makeWallet(),
    sellerOf(ARTICLE),
    sellerOf(FILE),
  ]);
  if (article === files) throw new Error('this needs two sellers');
  const attached = await kit.signAndSubmitAdmin(
    await kit.policies.add(device.contextRuleId, policy, onlySeller(article, 800_000n)),
  );
  need(
    'attach policy with the passkey',
    attached.success,
    attached.success
      ? `wallet ${contractId}, rule ${device.contextRuleId}: only ${article}, 0.08 USDC a day · tx ${attached.hash}`
      : attached.error.message,
  );

  // Why the shop refused a signed payment, for this script's output only.
  let shopError = '';
  const direct = platform.fetch;
  platform.fetch = async (input, init) => {
    const res = await direct(input, init);
    const header = res.headers.get('PAYMENT-REQUIRED');
    if (new Headers(init?.headers).has('PAYMENT-SIGNATURE') && header !== null) {
      shopError = z.object({ error: z.string().default('') }).parse(fromBase64Json(header)).error;
    }
    return res;
  };
  const penny = createPenny(
    platform,
    config,
    rpcChainIo(config, { walletContractId: () => Promise.resolve(contractId) }),
  );
  const approver: Approver = { ask: () => Promise.resolve({ approved: true, trustSite: false }) };
  const pay = (path: string) => penny.fetch(shop(path), undefined, { approver, surface: 'web' });
  const balance = (): Promise<bigint> => {
    penny.wallet.invalidate();
    return penny.wallet.balance(contractId);
  };
  const paid = async (step: string): Promise<void> => {
    const before = await balance();
    const res = await pay(ARTICLE).catch((e: unknown) => {
      throw new Error(`${step}: the shop said "${shopError}"`, { cause: e });
    });
    const [receipt] = await penny.receipts.list({ limit: 1 });
    record(
      step,
      res.status === 200 && before - (await balance()) === 500_000n,
      `0.05 USDC · tx ${receipt?.txHash ?? '?'}`,
    );
  };
  const refused = async (step: string, path: string): Promise<void> => {
    const before = await balance();
    let said = 'it was paid';
    try {
      await pay(path);
    } catch (e) {
      said = e instanceof PennyError ? causes(e) : String(e);
    }
    const moved = before - (await balance());
    record(
      step,
      said.includes(REFUSED) && moved === 0n,
      `${said.includes(REFUSED) ? REFUSED : said.slice(0, 600)} · balance moved ${moved}`,
    );
  };
  const setSeller = async (seller: string, limit: bigint) => {
    const result = await kit.executeAndSubmit(policy, 'set_seller', [
      address(contractId),
      u32(device.contextRuleId),
      address(seller),
      i128(limit),
    ]);
    if (!result.success) throw new Error(`set_seller: ${result.error.message}`);
    return result.hash;
  };

  await paid('approved seller is paid');
  await refused('seller that is not approved is refused', FILE);
  await refused('approved seller over its budget is refused', ARTICLE);
  const raised = await setSeller(article, 1_000_000n);
  record('passkey raises the budget to 0.10', true, `tx ${raised}`);
  await paid('the seller is paid again');

  // 7. A payment signed while the file seller was approved, sent after the passkey blocked it.
  await setSeller(files, 2_500_000n);
  let signedTx = '';
  const online = platform.fetch;
  platform.fetch = (input, init) => {
    const header = new Headers(init?.headers).get('PAYMENT-SIGNATURE');
    if (header === null) return online(input, init);
    signedTx = PaymentSignature.parse(fromBase64Json(header)).payload.transaction;
    return Promise.reject(new TypeError('kept back by the test'));
  };
  await pay(FILE).catch(() => undefined);
  platform.fetch = online;
  const blocked = await setSeller(files, 0n);
  const before = await balance();
  const signed = TransactionBuilder.fromXDR(signedTx, Networks.TESTNET);
  if (!('operations' in signed)) throw new Error('unexpected fee-bump transaction');
  const [transfer] = signed.operations;
  const envelope = xdr.TransactionEnvelope.fromXdr(signedTx, 'base64');
  const ext = envelope.type === 'envelopeTypeTx' ? envelope.v1.tx.ext : undefined;
  if (ext === undefined || !('sorobanData' in ext)) throw new Error('no resources in the payment');
  if (transfer?.type !== 'invokeHostFunction') throw new Error('not a contract call');
  const late = new TransactionBuilder(await server.getAccount(deployer.publicKey()), {
    fee: '20000000',
    networkPassphrase: Networks.TESTNET,
    sorobanData: ext.sorobanData,
  })
    .addOperation(Operation.invokeHostFunction({ func: transfer.func, auth: transfer.auth ?? [] }))
    .setTimeout(60)
    .build();
  late.sign(deployer);
  const sent = await server.sendTransaction(late);
  const outcome = await server.pollTransaction(sent.hash, { attempts: 30 });
  // The failed transaction's own record names the contract and the code.
  const events = 'diagnosticEventsXdr' in outcome ? (outcome.diagnosticEventsXdr ?? []) : [];
  const named = events
    .map(({ event }) => JSON.stringify(event))
    .some(
      (e) =>
        e.includes(`"contract_id":"${policy}"`) &&
        e.includes(`{"error":{"contract":${SELLER_NOT_APPROVED}}}`),
    );
  record(
    'a payment signed before the seller was blocked fails on-chain',
    outcome.status === rpc.Api.GetTransactionStatus.FAILED && named && (await balance()) === before,
    `${outcome.status}, ${named ? `policy error ${SELLER_NOT_APPROVED} (SellerNotApproved)` : 'reason not found'} · tx ${sent.hash} · blocked in tx ${blocked}`,
  );

  console.log(failed ? '\n✗ Something above failed.' : '\n✓ All steps passed.');
  process.exit(failed ? 1 : 0);
}

await main();
