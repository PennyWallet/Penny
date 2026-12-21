/**
 * Shared spike helpers: testnet constants, git-ignored state, RPC submission, evidence log.
 * Contract IDs below are the shared smart-account-kit testnet deployments (kit repo
 * demo/.env.example and docs/deployments-stellar-accounts-0.8-2026-10-25.md), checked on-chain
 * by 01-accounts.ts. They move to packages/core/src/config/networks.ts in R3.03, not before.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  Address,
  Asset,
  Contract,
  Keypair,
  Networks,
  Operation,
  rpc,
  scValToNative,
  TransactionBuilder,
  type Transaction,
  type FeeBumpTransaction,
  xdr,
} from '@stellar/stellar-sdk';

export const NETWORK = 'stellar:testnet' as const;
export const PASSPHRASE = Networks.TESTNET;
export const RPC_URL = 'https://soroban-testnet.stellar.org';
export const FRIENDBOT = 'https://friendbot.stellar.org';
export const USDC_SAC = 'CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA';
export const USDC_ISSUER = 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5';
export const USDC = new Asset('USDC', USDC_ISSUER);
export const KIT = {
  accountWasmHash: 'c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1',
  webauthnVerifier: 'CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F',
  ed25519Verifier: 'CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4',
  spendingLimitPolicy: 'CC3CEYQAP6NPNFIYSWL5MVZRCPJZGWX4XO7WDEJOUVGO2FZX5OONYPA5',
  relayerUrl: 'https://smart-account-relayer-proxy.sdf-ecosystem.workers.dev',
} as const;
export const PWA_ORIGIN = 'http://localhost:5173';

const here = dirname(fileURLToPath(import.meta.url));
const stateDir = join(here, '..', '.state');
const statePath = join(stateDir, 'state.json');
const evidencePath = join(stateDir, 'evidence.jsonl');

export type SpikeState = Record<string, unknown> & {
  keys?: Record<string, string>;
};

export function loadState(): SpikeState {
  return existsSync(statePath) ? (JSON.parse(readFileSync(statePath, 'utf8')) as SpikeState) : {};
}

export function saveState(state: SpikeState): void {
  mkdirSync(stateDir, { recursive: true });
  writeFileSync(statePath, JSON.stringify(state, null, 2) + '\n', { mode: 0o600 });
}

/** Records a result for docs/spike-notes.md. Never pass secrets. */
export function evidence(step: string, data: Record<string, unknown>): void {
  mkdirSync(stateDir, { recursive: true });
  const line = { at: new Date().toISOString(), step, ...data };
  appendFileSync(evidencePath, JSON.stringify(line) + '\n');
  console.log(`[${step}]`, JSON.stringify(data));
}

export const server = new rpc.Server(RPC_URL);

export function keypair(state: SpikeState, name: string): Keypair {
  state.keys ??= {};
  const existing = state.keys[name];
  if (existing) return Keypair.fromSecret(existing);
  const kp = Keypair.random();
  state.keys[name] = kp.secret();
  saveState(state);
  return kp;
}

export async function friendbot(publicKey: string): Promise<'funded' | 'already'> {
  try {
    await server.getAccount(publicKey);
    return 'already';
  } catch {
    const res = await fetch(`${FRIENDBOT}?addr=${encodeURIComponent(publicKey)}`);
    if (!res.ok) throw new Error(`friendbot ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return 'funded';
  }
}

export async function submit(tx: Transaction | FeeBumpTransaction): Promise<rpc.Api.GetSuccessfulTransactionResponse> {
  const sent = await server.sendTransaction(tx);
  if (sent.status === 'ERROR') {
    throw new Error(`send failed: ${sent.errorResult?.result.type ?? 'unknown'}`);
  }
  const final = await server.pollTransaction(sent.hash, { attempts: 30 });
  if (final.status !== 'SUCCESS') {
    throw new Error(`tx ${sent.hash} ${final.status}`);
  }
  return final as rpc.Api.GetSuccessfulTransactionResponse;
}

export async function classicTx(source: Keypair, ops: ReturnType<typeof Operation.payment>[]): Promise<string> {
  const account = await server.getAccount(source.publicKey());
  const builder = new TransactionBuilder(account, { fee: '1000', networkPassphrase: PASSPHRASE }).setTimeout(60);
  for (const op of ops) builder.addOperation(op);
  const tx = builder.build();
  tx.sign(source);
  const res = await submit(tx);
  return res.txHash;
}

/** Reads a SEP-41 balance through simulation (works for G and C addresses). */
export async function tokenBalance(token: string, holder: string, sourcePublicKey: string): Promise<bigint> {
  const account = await server.getAccount(sourcePublicKey);
  const tx = new TransactionBuilder(account, { fee: '100', networkPassphrase: PASSPHRASE })
    .addOperation(new Contract(token).call('balance', new Address(holder).toScVal()))
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim) || !sim.result) throw new Error(`balance sim failed`);
  return BigInt(scValToNative(sim.result.retval) as bigint | number);
}

/** Reads the spending-limit policy state for (rule, account) straight from the policy contract. */
export async function spendingLimitData(
  policy: string,
  ruleId: number,
  account: string,
  sourcePublicKey: string,
): Promise<{ spending_limit: bigint; period_ledgers: number; cached_total_spent: bigint; spending_history: unknown[] }> {
  const src = await server.getAccount(sourcePublicKey);
  const tx = new TransactionBuilder(src, { fee: '100', networkPassphrase: PASSPHRASE })
    .addOperation(new Contract(policy).call('get_spending_limit_data', xdr.ScVal.scvU32(ruleId), new Address(account).toScVal()))
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim) || !sim.result) throw new Error('policy read failed');
  return scValToNative(sim.result.retval) as never;
}

export function usdc(baseUnits: bigint): string {
  const whole = baseUnits / 10_000_000n;
  const frac = (baseUnits % 10_000_000n).toString().padStart(7, '0');
  return `${whole}.${frac} USDC`;
}
