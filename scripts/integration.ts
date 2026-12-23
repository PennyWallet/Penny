/**
 * Scripted testnet run (`pnpm test:integration`): proves the on-chain model end to end against the running demo
 * (`pnpm demo`: merchants with /relay, /faucet and the x402 routes). Prints every transaction hash.
 *
 * 1. Create a wallet with a passkey (deploy through /relay)        → deploy tx
 * 2. Add a device rule with a 0.20 USDC/day cap                    → rule tx
 * 2b. Connect the same passkey from an empty profile with a handoff link (R5.14, D26) → same wallet;
 *     a forged link (wrong creation tx) is refused
 * 3. Claim 2 test USDC from the faucet                             → faucet tx
 * 4. Pay the x402 article (0.05) through Penny's normal pipeline   → payment tx
 * 4a. Pay it again, but lose the site's answer                       → found on-chain by nonce, never re-sent (R9.24)
 * 4b. Optional (`--third-party <url>`): pay another site's x402 page; reported, not counted (R9.11)
 * 5. Over the cap: the file (0.25) is refused ON-CHAIN. The client is given a lying chain reader that says the
 *    whole cap is free, so `decide()` lets it through; only the wallet's spending-limit policy stops it.
 * 6. Revoke the device (passkey), then pay with its key, as a stale device that hasn't heard would:
 *    refused ON-CHAIN (the rule is gone). The device reads the chain, sees its rule is gone, marks itself
 *    revoked and reports DEVICE_REVOKED (R7.01), where an over-cap refusal (step 5) stays a plain refusal.
 * 7. Pair another device (outside key, extension cap) as PWA /approve does, then verify it the way the device
 *    does, through RPC only; a different key and the revoked rule from step 6 must both fail the check.
 *
 * MPP is P1 (D22) and not run here. Node has no WebAuthn, so the passkey is a software authenticator running
 * the kit's real passkey code path (verified on-chain by the real WebAuthn verifier); the PWA uses the
 * browser's. Steps 5 and 6 are the only payments that skip a client check, on purpose (Constraints.md §3.2).
 * A refused payment never reaches a transaction: the auth check fails in simulation, so there is no failed
 * tx hash; the script records the chain's error instead, and checks the balance did not move.
 *
 * Usage: pnpm test:integration [--env <file>]   (default: the hub .env from `pnpm run setup`; never printed)
 *
 * Roadmap: R7.02, R5.07, R7.01 · Design: ARCHITECTURE.md §9.4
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
  handoffCodeFrom,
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
import { Keypair } from '@stellar/stellar-sdk';
import { z } from 'zod';
import { healthReport } from './lib/health-report.js';
import { SoftPasskey } from './lib/soft-passkey.js';

const HUB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CAP = 2_000_000n; // 0.20 USDC/day: room for the 0.05 article three times, not for the 0.25 file
const ARTICLE = '/article/hello-paid-web';
const FILE = '/files/paid-web-sample.csv';

/** `--third-party <url>`: also pay someone else's x402 page (R9.11). Reported, never counted as a step. */
let thirdPartyUrl: string | undefined;

type Step = { step: string; ok: boolean; detail: string };
const results: Step[] = [];
function record(step: string, ok: boolean, detail: string): void {
  results.push({ step, ok, detail });
  console.log(`${ok ? '✓' : '✗'} ${step}: ${detail}`);
}

function loadConfig(): PennyConfig {
  const { values } = parseArgs({
    options: { env: { type: 'string' }, 'third-party': { type: 'string' } },
  });
  thirdPartyUrl = values['third-party'];
  const path = resolve(values.env ?? join(HUB, '.env'));
  if (!existsSync(path)) {
    console.error(`✗ No ${path}. Run \`pnpm run setup\` first, or pass --env <file>.`);
    process.exit(1);
  }
  // Only the public keys are parsed; secrets in the file are never read into this process's output.
  return parseConfig(parseEnv(readFileSync(path, 'utf8')));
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
  const created = await wallet.create(`integration ${new Date().toISOString().slice(0, 16)}`);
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
  //    through RPC only (penny.pairing.verify → rpcChainIo rules). A wrong key and the removed rule must fail.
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
  const ok = await device_.pairing.verify(paired.callback, outside);
  const wrongKey = await device_.pairing.verify(paired.callback, Keypair.random().publicKey());
  const goneRule = await device_.pairing.verify(
    { contractId, ruleId: device.contextRuleId },
    device.publicKey,
  );
  record(
    'device verifies pairing on-chain',
    ok.ok && !wrongKey.ok && !goneRule.ok,
    `this key: ${ok.ok ? 'ok' : ok.reason} · other key: ${wrongKey.ok ? 'ok' : wrongKey.reason} · revoked rule: ${goneRule.ok ? 'ok' : goneRule.reason}`,
  );

  const failed = results.filter((r) => !r.ok);
  console.log(failed.length === 0 ? '\nAll steps passed.' : `\n${failed.length} step(s) failed.`);
  process.exit(failed.length === 0 ? 0 : 1);
}

main().catch((e: unknown) => {
  console.error(`✗ ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});
