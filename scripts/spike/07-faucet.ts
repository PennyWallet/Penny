/**
 * R4.06 testnet run: POST /faucet on the REAL merchants app (createApp) sends 2 USDC to the spike smart
 * account, then a second claim for the same wallet is refused (429). The faucet key is the spike funder
 * (it holds DEX-bought USDC); keys stay in memory and the hub .env is never read or written.
 * Run: pnpm --filter @penny/spike exec tsx 07-faucet.ts
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { Keypair } from '@stellar/stellar-sdk';
import { parseServerEnv } from '../../apps/merchants/src/env.js';
import { createApp } from '../../apps/merchants/src/server.js';
import { evidence, keypair, loadState, tokenBalance, USDC_SAC, usdc } from './lib/common.js';

const here = dirname(fileURLToPath(import.meta.url));
const state = loadState();
if (!state.contractId) throw new Error('run 02-wallet.ts first');
const wallet = String(state.contractId);
const funder = keypair(state, 'funder');
const example = parseEnv(readFileSync(join(here, '../../.env.example'), 'utf8'));
const env = parseServerEnv({
  ...example,
  FACILITATOR_SECRET: Keypair.random().secret(),
  FAUCET_SECRET: funder.secret(),
  MERCHANT_ARTICLE_SECRET: Keypair.random().secret(),
  MERCHANT_AI_SECRET: Keypair.random().secret(),
  MERCHANT_FILES_SECRET: Keypair.random().secret(),
});
const app = createApp(env);
const claim = () =>
  app.request('/faucet', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ wallet }) });

const before = await tokenBalance(USDC_SAC, wallet, funder.publicKey());
const first = await claim();
const firstBody = (await first.json()) as Record<string, unknown>;
const after = await tokenBalance(USDC_SAC, wallet, funder.publicKey());
const second = await claim();
evidence('R4.06', {
  faucet: funder.publicKey(),
  wallet,
  first: { status: first.status, ...firstBody },
  walletBefore: usdc(before),
  walletAfter: usdc(after),
  second: { status: second.status, ...((await second.json()) as Record<string, unknown>) },
});
