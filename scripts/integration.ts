/**
 * Scripted testnet run (`pnpm test:integration`): proves the on-chain model end to end against the running demo
 * (`pnpm demo`: merchants with /relay, /faucet and the x402 routes). Prints every transaction hash.
 *
 * 1. Create a wallet with a passkey (deploy through /relay)        → deploy tx
 * 2. Add a device rule with a 0.24 USDC/day cap                    → rule tx
 * 2b. Connect the same passkey from an empty profile with a handoff link (R5.14, D26) → same wallet;
 *     a forged link (wrong creation tx) is refused
 * 3. Claim 2 test USDC from the faucet                             → faucet tx
 * 4. Pay the x402 article (0.05) through Penny's normal pipeline   → payment tx
 * 4a. Pay it again, but lose the site's answer                       → found on-chain by nonce, never re-sent (R9.24)
 * 4c. Pay the MPP answer (0.02): same pipeline, other protocol (R4.04); a replay of its credential is refused
 * 4d. A shop takes the payment, says it didn't and asks a new price: Penny stops, one payment (R9.92)
 * 4b. Optional (`--third-party <url>`): pay another site's x402 page; reported, not counted (R9.11)
 * 5. Over the cap: the file (0.25) is refused ON-CHAIN. The client is given a lying chain reader that says the
 *    whole cap is free, so `decide()` lets it through; only the wallet's spending-limit policy stops it.
 * 6. Revoke the device (passkey), then pay with its key, as a stale device that hasn't heard would:
 *    refused ON-CHAIN (the rule is gone). The device reads the chain, sees its rule is gone, marks itself
 *    revoked and reports DEVICE_REVOKED (R7.01), where an over-cap refusal (step 5) stays a plain refusal.
 * 7. Pair another device (outside key, extension cap) as PWA /approve does, then verify it the way the device
 *    does, through RPC only; a different key and the revoked rule from step 6 must both fail the check.
 * 8. The `stellar-pay` program pairs, pays with --yes, and refuses a price above its ceiling (R8.02) or a shop
 *    that isn't on its list (R9.60)
 * 8b. Optional (`--other-shop <url>`): it pays a separate shop that uses our public facilitator (R10.09)
 * 8c. Another one pairs with approved sellers only: the chain holds it to them, each up to its share, even with its
 *    own list deleted (R8.01), and its first payment stays under the fee limit that x402 shops have by default,
 *    because /relay paid its storage ahead (R9.78). Optional (`--standard-shop <url>`): it also pays a shop that uses the standard x402
 *    facilitator, which refuses the terminal of step 8 (R9.77)
 * 9. A backup passkey: works alone from an empty profile, removes a device and the lost main passkey (R8.03)
 *
 * Node has no WebAuthn, so the passkey is a software authenticator running
 * the kit's real passkey code path (verified on-chain by the real WebAuthn verifier); the PWA uses the
 * browser's. Steps 5 and 6 are the only payments that skip a client check, on purpose (Constraints.md §3.2).
 * A refused payment never reaches a transaction: the auth check fails in simulation, so there is no failed
 * tx hash; the script records the chain's error instead, and checks the balance did not move.
 *
 * Usage: pnpm test:integration [--env <file>]   (default: the hub .env from `pnpm run setup`; never printed)
 *
 * Roadmap: R7.02, R5.07, R7.01 · Design: ARCHITECTURE.md §9.4
 */
import { execFile } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, parseEnv } from 'node:util';
import {
  createDexieKeyStore,
  createDexieStore,
  createKitStorage,
  createPasskeyKit,
  createPasskeyWallet,
  handoffCodeFrom,
  pairingCode,
  parseApproveFragment,
  SERVER_ONLY_KEYS,
  handoffLink,
  parseHandoff,
  createPenny,
  DEFAULTS,
  formatUsdc,
  parseConfig,
  PennyDb,
  PennyError,
  rpcChainIo,
  type Approver,
  type ChainIo,
  type DeviceKey,
  type KeyStore,
  type PennyConfig,
  type Platform,
  type Receipt,
} from '@penny/core';
import { Keypair, Networks, rpc, TransactionBuilder } from '@stellar/stellar-sdk';
import { z } from 'zod';
import { healthReport } from './lib/health-report.js';
import { SoftPasskey } from './lib/soft-passkey.js';

const HUB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CAP = 2_400_000n; // 0.24 USDC/day: room for the small payments below, not for the 0.25 file
const ARTICLE = '/article/hello-paid-web';
const ANSWER = '/ai/answer?q=What+is+MPP';
const FILE = '/files/paid-web-sample.csv';

/** `--third-party <url>`: also pay someone else's x402 page (R9.11). Reported, never counted as a step. */
let thirdPartyUrl: string | undefined;
/** `--other-shop <url>`: a page of a separate shop that settles through our public facilitator (R10.09). */
let otherShopUrl: string | undefined;
/** `--standard-shop <url>`: a paid page whose shop uses the standard x402 facilitator, not ours (R9.77). */
let standardShopUrl: string | undefined;
/** What `@x402/stellar` lets a payment cost in network fees unless the shop's payment service raises it, in stroops. */
const DEFAULT_FEE_LIMIT = 50_000;
/** The public values, handed to the `stellar-pay` process. */
let publicEnv: Record<string, string> = {};

type Step = { step: string; ok: boolean; detail: string };
const results: Step[] = [];
function record(step: string, ok: boolean, detail: string): void {
  results.push({ step, ok, detail });
  console.log(`${ok ? '✓' : '✗'} ${step}: ${detail}`);
}

function loadConfig(): PennyConfig {
  const { values } = parseArgs({
    options: {
      env: { type: 'string' },
      'third-party': { type: 'string' },
      'other-shop': { type: 'string' },
      'standard-shop': { type: 'string' },
    },
  });
  thirdPartyUrl = values['third-party'];
  otherShopUrl = values['other-shop'];
  standardShopUrl = values['standard-shop'];
  const path = resolve(values.env ?? join(HUB, '.env'));
  if (!existsSync(path)) {
    console.error(`✗ No ${path}. Run \`pnpm run setup\` first, or pass --env <file>.`);
    process.exit(1);
  }
  // Only the public keys are parsed; secrets in the file are never read into this process's output.
  const env = parseEnv(readFileSync(path, 'utf8'));
  const secret = new Set<string>(SERVER_ONLY_KEYS);
  publicEnv = Object.fromEntries(
    Object.entries(env).flatMap(([k, v]) => (v === undefined || secret.has(k) ? [] : [[k, v]])),
  );
  return parseConfig(env);
}

/** The most a settled payment could have cost in network fees, in stroops: what a payment service checks. */
async function declaredFee(rpcUrl: string, hash: string): Promise<number | undefined> {
  const found = await new rpc.Server(rpcUrl).getTransaction(hash);
  if (found.status !== rpc.Api.GetTransactionStatus.SUCCESS) return undefined;
  return Number(TransactionBuilder.fromXDR(found.envelopeXdr, Networks.TESTNET).fee);
}

/** A fresh Penny platform for Node: core's Dexie store and key store over fake-indexeddb. */
async function nodePlatform(name: string): Promise<Platform> {
  // fake-indexeddb is core's own test dependency; resolved from there so scripts/ adds no dependency.
  const fromCore = createRequire(join(HUB, 'packages/core/package.json'));
  const idb = (await import(fromCore.resolve('fake-indexeddb'))) as {
    IDBFactory: new () => unknown;
    IDBKeyRange: unknown;
  };
  const options = {
    indexedDB: new idb.IDBFactory(),
    IDBKeyRange: idb.IDBKeyRange,
  } as ConstructorParameters<typeof PennyDb>[1];
  const db = new PennyDb(`${name}-${Date.now()}`, options);
  return {
    store: createDexieStore(db),
    keyStore: createDexieKeyStore(db),
    logger: {
      info: () => undefined,
      warn: (m) => console.warn(`  [core] ${m}`),
      error: (m) => console.error(`  [core] ${m}`),
    },
    now: () => Date.now(),
    openUrl: () => undefined,
    fetch: (input, init) => fetch(input, init),
  };
}

const approveAll: Approver = { ask: () => Promise.resolve({ approved: true, trustSite: false }) };

/** True only when the chain refused (auth failed in simulation), not one of Penny's own client checks. */
function causes(e: unknown): string {
  let text = '';
  for (let c: unknown = e, i = 0; c instanceof Error && i < 5; c = c.cause, i++) {
    if (i > 0) text += ` ${c.message}`;
  }
  return text.trim();
}

function refusedByChain(e: unknown): boolean {
  return (
    e instanceof PennyError &&
    /Error\(Auth, InvalidAction\)|Error\(Contract, #\d+\)/.test(causes(e))
  );
}

function chainError(e: unknown): string {
  return (e instanceof PennyError ? causes(e) : String(e)).slice(-160);
}

async function main(): Promise<void> {
  const config = loadConfig();
  const health = healthReport(
    await (await fetch(new URL('/health', config.merchantsOrigin))).json(),
  );
  if (!health.ok) {
    console.error(
      `✗ The demo is not healthy (${config.merchantsOrigin}/health). Start it with \`pnpm demo\`.`,
    );
    process.exit(1);
  }

  const platform = await nodePlatform('penny-integration');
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

  // 1–2. Wallet and device rule.
  const created = await wallet.create(`integration ${new Date().toISOString().slice(5, 16)}`);
  record('create wallet', true, `${created.wallet.contractId} · tx ${created.deployTx}`);
  const { device, tx: ruleTx } = await wallet.addDevice({
    surface: 'web',
    label: 'integration device',
    capPerPeriod: CAP,
  });
  record(
    'add device',
    true,
    `rule ${device.contextRuleId} (${formatUsdc(CAP)} USDC/day) · tx ${ruleTx}`,
  );

  // 2b. Another browser profile (R5.14, D26): empty storage, same passkey. The first profile makes a handoff
  // link; the second connects from it, the kit verifying it on-chain. A forged link must be refused. The
  // kit's indexer path is tried once and only reported (the shared indexer had no births on 2026-12-22).
  {
    const otherProfile = async () => {
      const other = await nodePlatform('penny-integration-other-profile');
      const otherStorage = createKitStorage({ inMemory: true });
      return createPasskeyWallet({
        kit: createPasskeyKit(config, {
          rpId: new URL(config.pwaOrigin).hostname,
          origin: config.pwaOrigin,
          testAuthenticator: passkey.api as never,
          storage: otherStorage,
        }),
        kitStorage: otherStorage,
        store: other.store,
        keyStore: other.keyStore,
        config,
        now: () => Date.now(),
      });
    };
    try {
      await (await otherProfile()).connect();
      console.log('ℹ indexer path: connected (the shared indexer has birth claims again)');
    } catch (e) {
      console.log(`ℹ indexer path: ${chainError(e).slice(0, 140)}`);
    }

    const link = handoffLink(config.pwaOrigin, await wallet.exportHandoff());
    const received = parseHandoff(handoffCodeFrom(link) ?? '');
    const forged = { ...received, creationTransactionHash: ruleTx };
    let forgedRefused = false;
    try {
      await (await otherProfile()).connectFromHandoff(forged);
    } catch (e) {
      forgedRefused = e instanceof PennyError && e.code === 'INVALID_REQUEST';
    }
    const started = Date.now();
    let found = '';
    try {
      found = (await (await otherProfile()).connectFromHandoff(received)).contractId;
    } catch (e) {
      found = `error: ${chainError(e)}`;
    }
    record(
      'connect from another profile',
      found === created.wallet.contractId && forgedRefused,
      `${found === created.wallet.contractId ? 'same wallet' : found} via handoff link (${link.length} chars) in ${((Date.now() - started) / 1000).toFixed(1)} s · forged link ${forgedRefused ? 'refused' : 'NOT refused'}`,
    );
  }

  // 3. Test funds.
  const faucet = await fetch(new URL('/faucet', config.merchantsOrigin), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ wallet: created.wallet.contractId }),
  });
  const claimed = (await faucet.json()) as { ok?: boolean; tx?: string; message?: string };
  if (!faucet.ok || claimed.ok !== true)
    throw new Error(`faucet: ${claimed.message ?? faucet.status}`);
  record('faucet', true, `2 USDC · tx ${claimed.tx ?? '?'}`);

  const contractId = created.wallet.contractId;
  const chain = rpcChainIo(config, { walletContractId: () => Promise.resolve(contractId) });
  // Diagnostics for the optional third-party step: what that server said when it refused a signed payment.
  let thirdPartyRefusal = '';
  const thirdPartyHost = thirdPartyUrl === undefined ? undefined : new URL(thirdPartyUrl).host;
  const baseFetch = platform.fetch;
  platform.fetch = async (input, init) => {
    const res = await baseFetch(input, init);
    const url = new URL(input instanceof Request ? input.url : String(input));
    const signed = new Headers(init?.headers).has('PAYMENT-SIGNATURE');
    if (url.host === thirdPartyHost && signed && res.status === 402) {
      thirdPartyRefusal = await res
        .clone()
        .text()
        .catch(() => '');
      // The header's `error` field, read for this log only (never used to decide or sign anything).
      const header = res.headers.get('PAYMENT-REQUIRED');
      if (header !== null) {
        try {
          const parsed: unknown = JSON.parse(Buffer.from(header, 'base64').toString('utf8'));
          if (typeof parsed === 'object' && parsed !== null && 'error' in parsed) {
            thirdPartyRefusal = `${String(parsed.error)} ${thirdPartyRefusal}`;
          }
        } catch {
          // not JSON: keep the body text
        }
      }
    }
    return res;
  };
  const penny = createPenny(platform, config, chain);
  const balance = async (): Promise<bigint> => {
    penny.wallet.invalidate();
    return penny.wallet.balance(contractId);
  };

  // 4. A normal payment, timed (R7.04): until the approval sheet would show, and the whole round trip.
  const started = performance.now();
  let askedAfter = Number.NaN;
  const timedApprover: Approver = {
    ask: (...args) => {
      askedAfter = performance.now() - started;
      return approveAll.ask(...args);
    },
  };
  const res = await penny.fetch(new URL(ARTICLE, config.merchantsOrigin).toString(), undefined, {
    approver: timedApprover,
    surface: 'web',
  });
  const roundTrip = performance.now() - started;
  const [paid] = await penny.receipts.list({ limit: 1 });
  record(
    'pay x402 article',
    res.status === 200 && paid?.status === 'settled',
    `0.05 USDC · tx ${paid?.txHash ?? '?'} · approval asked after ${Math.round(askedAfter)} ms, paid page back after ${(roundTrip / 1000).toFixed(1)} s`,
  );

  // 4a. The site takes the payment but its answer never arrives (R9.24): Penny must find the transaction by the
  //     signature's nonce, without signing or sending again.
  const answering = platform.fetch;
  let signedSends = 0;
  let realTx = '';
  platform.fetch = async (input, init) => {
    const answer = await answering(input, init);
    if (!new Headers(init?.headers).has('PAYMENT-SIGNATURE')) return answer;
    signedSends++;
    const settled = z
      .object({ transaction: z.string() })
      .safeParse(
        JSON.parse(
          Buffer.from(answer.headers.get('PAYMENT-RESPONSE') ?? 'e30=', 'base64').toString('utf8'),
        ),
      );
    realTx = settled.success ? settled.data.transaction : '';
    throw new TypeError('connection lost');
  };
  let lostCode = '';
  try {
    await penny.fetch(new URL(ARTICLE, config.merchantsOrigin).toString(), undefined, {
      approver: approveAll,
      surface: 'web',
    });
  } catch (e) {
    lostCode = e instanceof PennyError ? e.code : String(e);
  }
  platform.fetch = answering;
  const [lost] = await penny.receipts.list({ limit: 1 });
  let foundAgain: Receipt | undefined;
  for (let i = 0; i < 10 && foundAgain === undefined; i++) {
    [foundAgain] = await penny.receipts.recheck();
    if (foundAgain === undefined) await new Promise((r) => setTimeout(r, 3_000));
  }
  record(
    'lost answer: payment found on-chain',
    lostCode === 'NETWORK_ERROR' &&
      lost?.status === 'unknown' &&
      lost.txHash === undefined &&
      signedSends === 1 &&
      realTx !== '' &&
      foundAgain?.status === 'settled' &&
      foundAgain.txHash === realTx,
    `was ${lost?.status ?? '?'} with no hash · now ${foundAgain?.status ?? 'still unknown'} · tx ${foundAgain?.txHash ?? '?'}`,
  );

  // 4c. The same pipeline over MPP (R4.04), then the same credential sent again: the shop must refuse it and
  //     no more money may move.
  const answerUrl = new URL(ANSWER, config.merchantsOrigin).toString();
  let credential = '';
  platform.fetch = (input, init) => {
    credential = new Headers(init?.headers).get('Authorization') ?? credential;
    return answering(input, init);
  };
  const beforeMpp = await balance();
  const mppRes = await penny.fetch(answerUrl, undefined, { approver: approveAll, surface: 'web' });
  platform.fetch = answering;
  const [mppPaid] = await penny.receipts.list({ limit: 1 });
  const replay = await fetch(answerUrl, { headers: { Authorization: credential } });
  const spent = beforeMpp - (await balance());
  record(
    'pay MPP answer',
    mppRes.status === 200 &&
      mppPaid?.protocol === 'mpp' &&
      mppPaid.status === 'settled' &&
      credential.startsWith('Payment ') &&
      replay.status === 402 &&
      spent === mppPaid.amount,
    `${formatUsdc(spent)} USDC · tx ${mppPaid?.txHash ?? '?'} · same credential again: ${replay.status}`,
  );

  // 4d. A shop that takes the payment, says it didn't, and asks a new price (R9.92): the person would say yes to
  //     anything, yet Penny must stop with one signature and one price paid.
  let dishonestSends = 0;
  platform.fetch = async (input, init) => {
    const answer = await answering(input, init);
    if (!new Headers(init?.headers).has('PAYMENT-SIGNATURE')) return answer;
    dishonestSends++;
    const quote = await answering(input);
    const asked = z
      .looseObject({ accepts: z.array(z.looseObject({ amount: z.string() })) })
      .parse(
        JSON.parse(
          Buffer.from(quote.headers.get('PAYMENT-REQUIRED') ?? 'e30=', 'base64').toString('utf8'),
        ),
      );
    for (const option of asked.accepts) option.amount = '900000';
    return new Response(null, {
      status: 402,
      headers: { 'PAYMENT-REQUIRED': Buffer.from(JSON.stringify(asked)).toString('base64') },
    });
  };
  const beforeDishonest = await balance();
  let stoppedWith = 'nothing: it paid';
  try {
    await penny.fetch(new URL(ARTICLE, config.merchantsOrigin).toString(), undefined, {
      approver: approveAll,
      surface: 'web',
    });
  } catch (e) {
    stoppedWith = e instanceof PennyError ? e.code : String(e);
  }
  platform.fetch = answering;
  const [first] = await penny.receipts.list({ limit: 1 });
  let taken: Receipt | undefined;
  for (let i = 0; i < 10 && taken === undefined; i++) {
    [taken] = await penny.receipts.recheck();
    if (taken === undefined) await new Promise((r) => setTimeout(r, 3_000));
  }
  const paidOnce = beforeDishonest - (await balance());
  record(
    'new price after a refusal: stops, one payment',
    stoppedWith === 'PRICE_CHANGED' &&
      dishonestSends === 1 &&
      first?.status === 'unknown' &&
      taken?.status === 'settled' &&
      paidOnce === taken.amount,
    `${stoppedWith} · ${dishonestSends} payment sent · ${formatUsdc(paidOnce)} USDC left the wallet · tx ${taken?.txHash ?? '?'}`,
  );

  // 4b. Optional: someone else's x402 page, through the same pipeline (R9.11). Its facilitator decides
  // whether a smart-account payer is accepted; the result is reported, never counted as a step.
  if (thirdPartyUrl !== undefined) {
    try {
      const other = await penny.fetch(thirdPartyUrl, undefined, {
        approver: approveAll,
        surface: 'web',
      });
      const [last] = await penny.receipts.list({ limit: 1 });
      console.log(
        `ℹ third-party ${new URL(thirdPartyUrl).host}: HTTP ${other.status} · receipt ${last?.status ?? '?'} · tx ${last?.txHash ?? 'none'}${thirdPartyRefusal === '' ? '' : ` · server said: ${thirdPartyRefusal.slice(0, 300)}`}`,
      );
    } catch (e) {
      const code = e instanceof PennyError ? `${e.code}: ` : '';
      console.log(
        `ℹ third-party ${new URL(thirdPartyUrl).host}: not paid (${code}${chainError(e) || String(e)})${thirdPartyRefusal === '' ? '' : ` · server said: ${thirdPartyRefusal.slice(0, 300)}`}`,
      );
    }
  }

  // 5. Over the cap, with the client's cap check fooled: the chain must refuse.
  const lyingChain: ChainIo = {
    ...chain,
    reader: {
      ...chain.reader,
      spendingLimitData: async (ruleId) => ({
        ...(await chain.reader.spendingLimitData(ruleId)),
        spending_limit: 10_000_000_000n, // "1000 USDC a day", whatever the policy says
        spending_history: [],
        cached_total_spent: 0n,
      }),
    },
  };
  const fooled = createPenny(platform, config, lyingChain);
  const beforeOver = await balance();
  try {
    await fooled.fetch(new URL(FILE, config.merchantsOrigin).toString(), undefined, {
      approver: approveAll,
      surface: 'web',
    });
    record('over-cap refused on-chain', false, 'the 0.25 payment went through');
  } catch (e) {
    const moved = beforeOver - (await balance());
    record(
      'over-cap refused on-chain',
      // Same chain error as a revoked key, but the rule is still there: must NOT be read as a revoke.
      moved === 0n &&
        refusedByChain(e) &&
        !(e instanceof PennyError && e.code === 'DEVICE_REVOKED'),
      `${chainError(e)} · balance moved ${formatUsdc(moved)}`,
    );
  }

  // 6. Revoke with the passkey, from an admin view that can't touch the device's key (as when the PWA revokes
  //    the extension), then pay with that key from a device record that hasn't heard of the revocation.
  const adminDevices: DeviceKey[] = [{ ...device }];
  const keepKey: KeyStore = { ...platform.keyStore, remove: () => Promise.resolve() };
  const admin = createPasskeyWallet({
    kit,
    store: {
      wallet: platform.store.wallet,
      devices: {
        list: () => Promise.resolve(adminDevices),
        put: (d) => {
          adminDevices[0] = d;
          return Promise.resolve();
        },
      },
    },
    keyStore: keepKey,
    config,
    now: () => Date.now(),
  });
  const revoked = await admin.revokeDevice(device.id);
  record(
    'revoke device',
    revoked.device.revoked,
    `rule ${device.contextRuleId} removed · tx ${revoked.tx}`,
  );
  const stale = createPenny(platform, config, chain);
  const beforeRevoked = await balance();
  try {
    await stale.fetch(new URL(ARTICLE, config.merchantsOrigin).toString(), undefined, {
      approver: approveAll,
      surface: 'web',
    });
    record('revoked key refused on-chain', false, 'the payment went through');
  } catch (e) {
    const moved = beforeRevoked - (await balance());
    record(
      'revoked key refused on-chain',
      moved === 0n && refusedByChain(e),
      `${chainError(e)} · balance moved ${formatUsdc(moved)}`,
    );
    // R7.01: the device learns it was disconnected (rule gone on-chain), not just "something went wrong".
    const local = (await platform.store.devices.list()).find((d) => d.id === device.id);
    record(
      'device sees it was disconnected',
      e instanceof PennyError && e.code === 'DEVICE_REVOKED' && local?.revoked === true,
      `${e instanceof PennyError ? e.code : String(e)} · local device revoked: ${String(local?.revoked)}`,
    );
  }

  // 7. Pairing (R5.07): the PWA approves another device's key; the device checks the result on-chain itself,
  //    through RPC only (penny.pairing.verify → rpcChainIo rules). A wrong key, another
  //    daily limit and the removed rule must fail.
  const outside = Keypair.random().publicKey();
  const paired = await wallet.approvePairing({
    publicKey: outside,
    label: 'integration extension',
    surface: 'extension',
    capUsdc: DEFAULTS.extensionCapPerDay.toString(),
  });
  record(
    'pair another device',
    paired.callback.contractId === contractId,
    `rule ${paired.callback.ruleId} for an outside key · tx ${paired.tx}`,
  );
  const device_ = createPenny(platform, config, chain); // the device's own view: chain reads only
  const ok = await device_.pairing.verify(paired.callback, outside, DEFAULTS.extensionCapPerDay);
  const wrongLimit = await device_.pairing.verify(
    paired.callback,
    outside,
    DEFAULTS.extensionCapPerDay + 1n,
  );
  const wrongKey = await device_.pairing.verify(paired.callback, Keypair.random().publicKey());
  const goneRule = await device_.pairing.verify(
    { contractId, ruleId: device.contextRuleId },
    device.publicKey,
  );
  record(
    'device verifies pairing on-chain',
    ok.ok && !wrongLimit.ok && !wrongKey.ok && !goneRule.ok,
    `this key: ${ok.ok ? 'ok' : ok.reason} · other limit: ${wrongLimit.ok ? 'ok' : wrongLimit.reason} · other key: ${wrongKey.ok ? 'ok' : wrongKey.reason} · revoked rule: ${goneRule.ok ? 'ok' : goneRule.reason}`,
  );

  /** Runs the real `stellar-pay` program with its own config folder. */
  const cliIn =
    (home: string) =>
    (...args: string[]) =>
      new Promise<{ code: number; out: string; err: string }>((done) => {
        execFile(
          process.execPath,
          [join(HUB, 'apps/cli/bin/stellar-pay.mjs'), ...args],
          {
            env: {
              ...process.env,
              ...publicEnv,
              PENNY_CONFIG_DIR: home,
              PENNY_KEYCHAIN: 'off',
            },
            timeout: 180_000,
          },
          (error, out, err) => {
            // A program stopped by the time limit has no exit code. That is a failure, never a 0.
            const stopped = error !== null && typeof error.code !== 'number';
            done({
              code: stopped ? -1 : Number(error?.code ?? 0),
              out,
              err: stopped ? `${err}\nstopped before it finished: ${error.message}` : err,
            });
          },
        );
      });

  // 8. The terminal (R8.02): the real `stellar-pay` program in its own process and config folder. It prints a
  //    pairing link, the web app side approves it, then it pays like an agent would, with no prompt.
  {
    const home = await mkdtemp(join(tmpdir(), 'penny-cli-'));
    const cli = cliIn(home);
    const login = await cli('login', '--print', '--name', 'integration terminal');
    const link = /https?:\/\/\S+\/approve(#\S+)/.exec(login.err)?.[1] ?? '';
    const request = parseApproveFragment(link);
    const sameCode = login.err.includes(await pairingCode(request.publicKey));
    const { callback, tx: cliRule } = await wallet.approvePairing(request);
    const early = await cli('pay', new URL(ARTICLE, config.merchantsOrigin).toString(), '--yes');
    const finish = await cli(
      'login',
      '--wallet',
      callback.contractId,
      '--rule',
      String(callback.ruleId),
    );
    record(
      'terminal pairs',
      sameCode && early.code === 3 && finish.code === 0,
      `rule ${callback.ruleId} · tx ${cliRule}${finish.code === 0 ? '' : ` · ${finish.err}`}`,
    );
    const paidRun = await cli('pay', new URL(ARTICLE, config.merchantsOrigin).toString(), '--yes');
    const cliTx = /tx\/([0-9a-f]{64})/.exec(paidRun.err)?.[1];
    record(
      'terminal pays with --yes',
      paidRun.code === 0 && cliTx !== undefined && paidRun.out.length > 500,
      `0.05 USDC · tx ${cliTx ?? '?'} · ${paidRun.out.length} characters on stdout${paidRun.code === 0 ? '' : ` · ${paidRun.err}`}`,
    );
    // Approved shops (R9.60). Adding one asks a person, so the list is written to the terminal's file here. The
    // MPP payment after this shows that an approved shop is still paid.
    const setShops = async (shops: string[]) => {
      const path = join(home, 'state.json');
      const state = z.looseObject({}).parse(JSON.parse(await readFile(path, 'utf8')));
      await writeFile(path, JSON.stringify({ ...state, shops }));
    };
    const askedToAdd = await cli('shops', 'add', config.merchantsOrigin);
    await setShops(['https://not-this-shop.example']);
    const notApproved = await cli(
      'pay',
      new URL(ANSWER, config.merchantsOrigin).toString(),
      '--yes',
    );
    record(
      'terminal refuses a shop that is not approved',
      askedToAdd.code === 3 &&
        notApproved.code === 3 &&
        notApproved.out === '' &&
        notApproved.err.includes('not one of your approved shops'),
      `exit ${notApproved.code} · adding one without a person: exit ${askedToAdd.code}`,
    );
    await setShops(
      [config.merchantsOrigin, otherShopUrl, standardShopUrl]
        .filter((url) => url !== undefined)
        .map((url) => new URL(url).origin),
    );
    const mppRun = await cli('pay', new URL(ANSWER, config.merchantsOrigin).toString(), '--yes');
    const mppTx = /tx\/([0-9a-f]{64})/.exec(mppRun.err)?.[1];
    record(
      'terminal pays MPP',
      mppRun.code === 0 && mppTx !== undefined && mppRun.out.includes('"question":"What is MPP?"'),
      `0.02 USDC · tx ${mppTx ?? '?'}${mppRun.code === 0 ? '' : ` · ${mppRun.err}`}`,
    );
    const tooDear = await cli('pay', new URL(FILE, config.merchantsOrigin).toString(), '--yes');
    const limits = await cli('limits', '--json');
    const left = z.object({ remaining: z.string() }).safeParse(JSON.parse(limits.out || '{}'));
    record(
      'terminal refuses a price above --max',
      tooDear.code === 3 && tooDear.out === '' && left.data?.remaining === '0.93',
      `exit ${tooDear.code} · ${left.data?.remaining ?? '?'} USDC left of 1.00 on-chain`,
    );

    // 8b. Optional (`--other-shop <url>`): a shop we don't run, settling through our public facilitator (R10.09).
    if (otherShopUrl !== undefined) {
      const other = await cli('pay', otherShopUrl, '--yes');
      const otherTx = /tx\/([0-9a-f]{64})/.exec(other.err)?.[1];
      record(
        'pay a separate shop',
        other.code === 0 && otherTx !== undefined,
        `${new URL(otherShopUrl).host} · tx ${otherTx ?? '?'} · ${other.err.trim().split('\n').at(0) ?? ''}`,
      );
    }
    if (standardShopUrl !== undefined) {
      const no = await cli('pay', standardShopUrl, '--yes');
      record(
        'a standard shop refuses a terminal that may pay anyone, which says how to pair for it',
        no.code === 4 && no.out === '' && no.err.includes(`login --seller ${standardShopUrl}`),
        `exit ${no.code} · ${no.err.trim().split('\n').at(-1) ?? ''}`,
      );
    }
  }

  // 8c. Approved sellers (R8.01): a second terminal asks to pay the article's seller only, and the chain holds it to
  //     that even after its own list is deleted, as someone who controls the terminal could do.
  {
    const home = await mkdtemp(join(tmpdir(), 'penny-cli-sellers-'));
    const cli = cliIn(home);
    const articleUrl = new URL(ARTICLE, config.merchantsOrigin).toString();
    const fileUrl = new URL(FILE, config.merchantsOrigin).toString();
    const approved = [articleUrl, ...(standardShopUrl === undefined ? [] : [standardShopUrl])];
    const login = await cli(
      ...['login', '--print', '--name', 'agent', ...approved.flatMap((url) => ['--seller', url])],
    );
    const request = parseApproveFragment(/\/approve(#\S+)/.exec(login.err)?.[1] ?? '');
    const { callback, device, tx } = await wallet.approvePairing(request);
    const finish = await cli(
      ...['login', '--wallet', callback.contractId, '--rule', String(callback.ruleId)],
    );
    record(
      `terminal pairs with ${approved.length} approved seller${approved.length === 1 ? '' : 's'}`,
      request.sellers?.length === approved.length && finish.code === 0,
      `rule ${callback.ruleId} · tx ${tx}${finish.code === 0 ? '' : ` · ${finish.err}`}`,
    );
    const paid = await cli('pay', articleUrl, '--yes');
    const paidTx = /tx\/([0-9a-f]{64})/.exec(paid.err)?.[1];
    record(
      'it pays that seller',
      paid.code === 0 && paid.out.length > 500,
      `0.05 USDC · tx ${paidTx ?? '?'}${paid.code === 0 ? '' : ` · ${paid.err}`}`,
    );
    const fee = paidTx === undefined ? undefined : await declaredFee(config.rpcUrl, paidTx);
    record(
      'its first payment is cheap enough for a shop with the default fee limit',
      fee !== undefined && fee <= DEFAULT_FEE_LIMIT,
      `${fee ?? '?'} of ${DEFAULT_FEE_LIMIT} stroops`,
    );
    if (standardShopUrl !== undefined) {
      const standard = await cli('pay', standardShopUrl, '--yes');
      record(
        'it pays the standard shop, through its own payment service',
        standard.code === 0 && /tx\/[0-9a-f]{64}/.test(standard.err),
        standard.err.trim().split('\n').at(0) ?? '',
      );
    }
    const Limits = z.object({
      sellers: z.array(z.object({ perDay: z.string(), spent: z.string() })),
    });
    const shares = Limits.parse(JSON.parse((await cli('limits', '--json')).out)).sellers;
    record(
      'each seller has its own share of the 1 USDC on-chain',
      shares.length === approved.length &&
        shares[0]?.spent === '0.05' &&
        shares.every((s) => s.perDay === (approved.length === 1 ? '1.00' : '0.50')),
      shares.map((s) => `${s.spent} spent of ${s.perDay}`).join(' · '),
    );
    const refused = await cli('pay', fileUrl, '--yes', '--max', '1');
    record(
      'it refuses another seller before signing',
      refused.code === 3 && refused.err.includes('not one of the sellers you approved'),
      `exit ${refused.code}`,
    );
    const path = join(home, 'state.json');
    const State = z.looseObject({ devices: z.record(z.string(), z.looseObject({})) });
    const state = State.parse(JSON.parse(await readFile(path, 'utf8')));
    for (const d of Object.values(state.devices)) delete d['sellers'];
    await writeFile(path, JSON.stringify(state));
    const before = await balance();
    const tampered = await cli('pay', fileUrl, '--yes', '--max', '1');
    const after = await balance();
    record(
      'the chain refuses it too, with the list deleted from the terminal',
      tampered.code !== 0 && tampered.out === '' && before === after,
      `exit ${tampered.code} · ${tampered.err.trim().split('\n').at(-1) ?? ''}`,
    );
    const again = await cli('pay', articleUrl, '--yes');
    record('it can still pay the approved seller', again.code === 0, `exit ${again.code}`);
    const gone = await wallet.revokeDevice(device.id);
    record('revoke it', true, `tx ${gone.tx}`);
  }

  // 9. Backup passkey (R8.03). A second passkey gets its own owner rule; from an empty profile with only the
  //    recovery link it opens the wallet, removes a device it never knew and then the main passkey; after that
  //    the main passkey can't change anything. (Two separate software passkeys, one per profile.)
  {
    const main = passkey.exportState();
    const made = await wallet.addBackupPasskey();
    const backupKey = passkey.exportState();
    record(
      'add backup passkey',
      main?.credentialId !== backupKey?.credentialId,
      `rule ${made.ruleId} · tx ${made.tx}`,
    );
    const alone = await wallet.approvePairing({
      publicKey: Keypair.random().publicKey(),
      label: 'after backup',
      surface: 'extension',
      capUsdc: '10000000',
    });
    record(
      'main passkey still works alone',
      true,
      `added rule ${alone.callback.ruleId} · tx ${alone.tx}`,
    );

    const fresh = await nodePlatform('penny-integration-recovery');
    const freshStorage = createKitStorage({ inMemory: true });
    const recovered = createPasskeyWallet({
      kit: createPasskeyKit(config, {
        rpId: new URL(config.pwaOrigin).hostname,
        origin: config.pwaOrigin,
        testAuthenticator: new SoftPasskey(config.pwaOrigin, backupKey).api as never,
        storage: freshStorage,
      }),
      kitStorage: freshStorage,
      store: fresh.store,
      keyStore: fresh.keyStore,
      config,
      now: () => Date.now(),
    });
    const link = handoffLink(config.pwaOrigin, made.handoff);
    const opened = await recovered.connectFromHandoff(parseHandoff(handoffCodeFrom(link) ?? ''));
    const view = createPenny(fresh, config, chain);
    const before = await view.access();
    record(
      'backup passkey opens the wallet from its link',
      opened.contractId === contractId &&
        before.filter((a) => a.kind === 'passkey').length === 2 &&
        [made.ruleId, alone.callback.ruleId].every((id) => before.some((a) => a.ruleId === id)) &&
        !before.some((a) => a.ruleId === device.contextRuleId),
      before.map((a) => `${a.ruleId} ${a.kind} ${a.name}`).join(' · '),
    );
    const cut = await recovered.removeAccess(alone.callback.ruleId);
    const lost = await recovered.removeAccess(0);
    const after = await view.access();
    record(
      'backup removes a device and the lost passkey',
      after.length === before.length - 2 &&
        after.some((a) => a.ruleId === made.ruleId) &&
        !after.some((a) => a.ruleId === 0 || a.ruleId === alone.callback.ruleId),
      `tx ${cut.tx ?? '?'} · tx ${lost.tx ?? '?'}`,
    );
    let mainRefused = '';
    try {
      await wallet.removeAccess(paired.callback.ruleId);
    } catch (e) {
      mainRefused = e instanceof PennyError ? causes(e) || e.message : String(e);
    }
    const last = await view.access();
    record(
      'the lost passkey can no longer change anything',
      mainRefused !== '' && last.some((a) => a.ruleId === paired.callback.ruleId),
      mainRefused.slice(0, 160),
    );
    // A link to someone else's wallet that uses this wallet's MAIN passkey as its "backup" must be refused.
    let trap = '';
    try {
      const victim = await nodePlatform('penny-integration-trap');
      const victimStorage = createKitStorage({ inMemory: true });
      await createPasskeyWallet({
        kit: createPasskeyKit(config, {
          rpId: new URL(config.pwaOrigin).hostname,
          origin: config.pwaOrigin,
          testAuthenticator: new SoftPasskey(config.pwaOrigin, main).api as never,
          storage: victimStorage,
        }),
        kitStorage: victimStorage,
        store: victim.store,
        keyStore: victim.keyStore,
        config,
        now: () => Date.now(),
      }).connectFromHandoff({ ...made.handoff, credentialId: main?.credentialId ?? '' });
    } catch (e) {
      trap = e instanceof PennyError ? e.message : String(e);
    }
    record("a link using another wallet's main passkey is refused", /isn't safe/.test(trap), trap);
  }

  const failed = results.filter((r) => !r.ok);
  console.log(failed.length === 0 ? '\nAll steps passed.' : `\n${failed.length} step(s) failed.`);
  process.exit(failed.length === 0 ? 0 : 1);
}

main().catch((e: unknown) => {
  console.error(`✗ ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});
