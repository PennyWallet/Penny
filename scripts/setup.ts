/**
 * `pnpm run setup`: builds everything from an EMPTY testnet (ARCHITECTURE.md §5.5). Every step is idempotent:
 * 1. Check Node; refuse anything but testnet; check that the RPC answers, before anything needs it.
 * 2. Keys for the facilitator, faucet and three merchants, and the MPP offer secret (kept from an existing .env unless --fresh).
 * 3. Friendbot XLM for each account.
 * 4. USDC trustlines for every G-address that receives USDC (faucet, merchants).
 * 5. Fund the faucet with testnet USDC bought on the testnet DEX with friendbot XLM (spike R2.10).
 * 6. Check the shared contracts (verifiers, spending-limit policy, USDC SAC, account WASM) exist on-chain.
 * 7. Our own seller policy (R8.01): created if missing, and its rent paid for 30 days. Optional: if it can't be
 *    created, setup says why and only approved sellers are off.
 * 8. Write .env (mode 600; also saved right after step 2). Prints public addresses and tx hashes only, NEVER a secret.
 *
 * Usage: pnpm run setup [--fresh] [--out <path>]
 * Roadmap: R4.01, R9.80 · Req: M6 · Design: ARCHITECTURE.md §5.5, Decision.md T20
 */
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { parseConfig, TESTNET_PASSPHRASE } from '@penny/core';
import {
  Asset,
  Keypair,
  Operation,
  rpc,
  TransactionBuilder,
  xdr,
  type Transaction,
} from '@stellar/stellar-sdk';
import { contractExists } from './lib/contract-exists.js';
import { localBuild, siteBudgetDeployer } from './lib/site-budget-contract.js';
import { mergeEnv, parseEnv, renderEnv, type EnvMap } from './lib/env-file.js';
import { reach } from './lib/reach.js';

const HUB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FRIENDBOT_URL = process.env['FRIENDBOT_URL'] ?? 'https://friendbot.stellar.org';
/** The faucet hands out 2 USDC per claim; keep enough for a demo day. */
const FAUCET_MIN_USDC = 10n * 10_000_000n;
const FAUCET_BUY_USDC = '20';
/** Upper bound of friendbot XLM to spend on that USDC (friendbot gives 10,000). */
const FAUCET_MAX_XLM = '5000';

const CHECK_CONNECTION = 'Check your connection or VPN.';
const RERUN = 'Then run `pnpm run setup` again: it carries on from where it stopped.';

const SITE_BUDGET_WASM = 'contracts/site-budget/target/wasm32v1-none/release/site_budget.wasm';

const ACCOUNTS = [
  { key: 'FACILITATOR_SECRET', label: 'facilitator', usdc: false },
  { key: 'RELAY_SPONSOR_SECRET', label: 'relay sponsor', usdc: false },
  { key: 'FAUCET_SECRET', label: 'faucet', usdc: true },
  { key: 'MERCHANT_ARTICLE_SECRET', label: 'merchant (article)', usdc: true },
  { key: 'MERCHANT_AI_SECRET', label: 'merchant (ai)', usdc: true },
  { key: 'MERCHANT_FILES_SECRET', label: 'merchant (files)', usdc: true },
] as const;

function step(msg: string): void {
  console.log(`\n▸ ${msg}`);
}
function fail(msg: string): never {
  console.error(`\n✗ ${msg}`);
  process.exit(1);
}

/** Atomic write, mode 600: the file holds secrets. */
function writeEnvFile(path: string, templateText: string, env: EnvMap): void {
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, renderEnv(templateText, env), { mode: 0o600 });
  renameSync(tmp, path);
}

function checkNode(): void {
  const [major = 0, minor = 0] = process.versions.node
    .split('.')
    .map((n) => Number.parseInt(n, 10));
  if (major < 22 || (major === 22 && minor < 13))
    fail(`Node 22.13+ is required (found ${process.versions.node})`);
}

async function submit(server: rpc.Server, tx: Transaction): Promise<string> {
  const sent = await server.sendTransaction(tx);
  if (sent.status === 'ERROR')
    throw new Error(`send failed: ${sent.errorResult?.result.type ?? 'unknown'}`);
  const final = await server.pollTransaction(sent.hash, { attempts: 30 });
  if (final.status !== 'SUCCESS') throw new Error(`tx ${sent.hash} ${final.status}`);
  return sent.hash;
}

async function classic(server: rpc.Server, source: Keypair, op: xdr.Operation): Promise<string> {
  const account = await server.getAccount(source.publicKey());
  const tx = new TransactionBuilder(account, { fee: '1000', networkPassphrase: TESTNET_PASSPHRASE })
    .addOperation(op)
    .setTimeout(60)
    .build();
  tx.sign(source);
  return submit(server, tx);
}

async function ensureFunded(server: rpc.Server, publicKey: string): Promise<'funded' | 'already'> {
  try {
    await server.getAccount(publicKey);
    return 'already';
  } catch {
    // The SDK answers "not found" for an RPC outage too, which is why main() checks the RPC first.
    const what = "It's Stellar's testnet faucet, which funds the demo's accounts.";
    const res = await reach(
      FRIENDBOT_URL,
      () => fetch(`${FRIENDBOT_URL}?addr=${encodeURIComponent(publicKey)}`),
      `${what} ${CHECK_CONNECTION}\n  ${RERUN}`,
    );
    if (!res.ok) {
      throw new Error(
        `${FRIENDBOT_URL} answered ${res.status}.\n  ${what} It may be busy, so wait a few minutes.\n  ${RERUN}`,
      );
    }
    return 'funded';
  }
}

async function usdcBalance(
  server: rpc.Server,
  usdc: Asset,
  holder: string,
): Promise<bigint | undefined> {
  // getSACBalance only takes contract holders, so a G-address is read through its trustline entry.
  const key = xdr.LedgerKey.trustline(
    new xdr.LedgerKeyTrustLine({
      accountId: Keypair.fromPublicKey(holder).xdrAccountId(),
      asset: usdc.toTrustLineXDRObject(),
    }),
  );
  const res = await server.getLedgerEntries(key);
  const data = res.entries[0]?.val;
  // No entry: the G-address has no USDC trustline yet.
  return data?.type === 'trustline' ? data.trustLine.balance : undefined;
}

async function main(): Promise<void> {
  const { values: args } = parseArgs({
    options: { fresh: { type: 'boolean', default: false }, out: { type: 'string' } },
  });
  checkNode();
  const outPath = resolve(args.out ?? join(HUB, '.env'));
  const templateText = readFileSync(join(HUB, '.env.example'), 'utf8');
  const template = parseEnv(templateText);
  const existing = existsSync(outPath) ? parseEnv(readFileSync(outPath, 'utf8')) : {};

  // Testnet only (Constraints.md §3.2): checked on the template AND on any existing file.
  for (const env of [template, existing]) {
    if (
      env['NETWORK'] !== undefined &&
      env['NETWORK'] !== '' &&
      env['NETWORK'] !== 'stellar:testnet'
    ) {
      fail('NETWORK must be stellar:testnet. Penny never touches mainnet.');
    }
  }

  step('Keys');
  const generated: EnvMap = {};
  for (const a of ACCOUNTS) generated[a.key] = Keypair.random().secret();
  generated['MPP_SECRET_KEY'] = randomBytes(32).toString('hex');
  const env = mergeEnv({
    template,
    existing,
    generated,
    secretKeys: [...ACCOUNTS.map((a) => a.key), 'MPP_SECRET_KEY'],
    fresh: args.fresh,
  });
  const keys = ACCOUNTS.map((a) => ({ ...a, kp: Keypair.fromSecret(env[a.key] ?? '') }));
  for (const k of keys) console.log(`  ${k.label.padEnd(20)} ${k.kp.publicKey()}`);
  // Saved before any testnet step, so a failure later never loses keys that friendbot already funded.
  writeEnvFile(outPath, templateText, env);

  const rpcUrl = env['RPC_URL'] ?? '';
  const server = new rpc.Server(rpcUrl);
  step('Testnet RPC');
  const { passphrase } = await reach(
    rpcUrl,
    () => server.getNetwork(),
    `Penny reads and writes Stellar testnet through it. ${CHECK_CONNECTION}\n` +
      `  If your network blocks it, set RPC_URL in ${outPath} to another public testnet RPC (the README names one).\n  ${RERUN}`,
  );
  if (passphrase !== TESTNET_PASSPHRASE) {
    fail(
      `RPC_URL must be a Stellar testnet RPC, and ${rpcUrl} isn't. Penny never touches mainnet.`,
    );
  }
  console.log(`  ok ${rpcUrl}`);

  const usdc = new Asset('USDC', env['USDC_ISSUER'] ?? '');
  // Assets match by contract ID (D9): the issuer's SAC must be the configured USDC contract.
  if (usdc.contractId(TESTNET_PASSPHRASE) !== env['USDC_SAC']) {
    fail('USDC_ISSUER does not derive USDC_SAC; check .env.example');
  }

  step('Friendbot XLM');
  for (const k of keys)
    console.log(`  ${k.label.padEnd(20)} ${await ensureFunded(server, k.kp.publicKey())}`);

  step('USDC trustlines');
  for (const k of keys.filter((x) => x.usdc)) {
    if ((await usdcBalance(server, usdc, k.kp.publicKey())) !== undefined) {
      console.log(`  ${k.label.padEnd(20)} already`);
      continue;
    }
    const hash = await classic(server, k.kp, Operation.changeTrust({ asset: usdc }));
    console.log(`  ${k.label.padEnd(20)} tx ${hash}`);
  }

  step('Faucet USDC');
  const faucet = keys.find((k) => k.key === 'FAUCET_SECRET');
  if (faucet === undefined) fail('no faucet key');
  const before = (await usdcBalance(server, usdc, faucet.kp.publicKey())) ?? 0n;
  if (before >= FAUCET_MIN_USDC) {
    console.log(`  balance ${before} base units: enough`);
  } else {
    try {
      const hash = await classic(
        server,
        faucet.kp,
        Operation.pathPaymentStrictReceive({
          sendAsset: Asset.native(),
          sendMax: FAUCET_MAX_XLM,
          destination: faucet.kp.publicKey(),
          destAsset: usdc,
          destAmount: FAUCET_BUY_USDC,
          path: [],
        }),
      );
      console.log(`  bought ${FAUCET_BUY_USDC} USDC on the testnet DEX: tx ${hash}`);
    } catch (e) {
      fail(
        `Could not buy USDC on the testnet DEX (${e instanceof Error ? e.message : 'unknown'}).\n` +
          `  Manual step: send testnet USDC to the faucet ${faucet.kp.publicKey()}, then rerun pnpm run setup.`,
      );
    }
  }

  step('Shared contracts on-chain');
  for (const name of [
    'WEBAUTHN_VERIFIER',
    'ED25519_VERIFIER',
    'SPENDING_LIMIT_POLICY',
    'USDC_SAC',
  ]) {
    const id = env[name] ?? '';
    const exists = await contractExists(server, id).catch(() =>
      fail(`Couldn't check ${name}: the testnet RPC didn't answer. Try again in a minute.`),
    );
    if (!exists) {
      fail(
        `${name} ${id} does not exist on testnet. SDF may have redeployed it: update .env.example.`,
      );
    }
    console.log(`  ${name.padEnd(22)} ok`);
  }
  const wasm = await server.getContractWasmByHash(
    Buffer.from(env['ACCOUNT_WASM_HASH'] ?? '', 'hex'),
  );
  if (wasm.length === 0) fail('ACCOUNT_WASM_HASH is not uploaded on testnet');
  console.log(`  ${'ACCOUNT_WASM_HASH'.padEnd(22)} ok (${wasm.length} bytes)`);

  step('Our seller policy');
  try {
    const policy = siteBudgetDeployer(server, faucet.kp, TESTNET_PASSPHRASE);
    let id = env['SITE_BUDGET_POLICY'] ?? '';
    const reuse = id !== '' && (await contractExists(server, id));
    if (!reuse) {
      if (!(await policy.hasCode())) {
        const wasm = localBuild(join(HUB, SITE_BUDGET_WASM));
        if (wasm === undefined)
          throw new Error(
            'its code is not on this testnet. Run `stellar contract build` in contracts/site-budget (its README lists the versions), then rerun setup',
          );
        await policy.upload(wasm);
      }
      id = await policy.create();
    }
    env['SITE_BUDGET_POLICY'] = id;
    console.log(`  ${'SITE_BUDGET_POLICY'.padEnd(22)} ${reuse ? 'ok' : 'created'} ${id}`);
    await policy.payRent(id);
    console.log('  rent paid for 30 days');
  } catch (e) {
    console.log(`  ✗ ${e instanceof Error ? e.message : 'unknown error'}`);
    if ((env['SITE_BUDGET_POLICY'] ?? '') === '')
      console.log('  Everything else works; `stellar-pay login --seller` is off.');
  }

  step('Write env');
  parseConfig(env); // the public half must already be valid for every surface
  writeEnvFile(outPath, templateText, env);
  console.log(`  wrote ${outPath} (secrets not shown)`);
  console.log('\n✓ Setup done. Next: pnpm demo');
}

main().catch((e: unknown) => {
  const message = e instanceof Error ? e.message : 'setup failed';
  // Both services answered at the start, so a bare "fetch failed" is the connection dropping partway.
  fail(
    message === 'fetch failed'
      ? `The connection to the testnet RPC dropped. ${CHECK_CONNECTION}\n  ${RERUN}`
      : message,
  );
});
