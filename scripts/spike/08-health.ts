/**
 * R4.08 testnet run: GET /health on the REAL merchants app (createApp). The facilitator is a fresh
 * friendbot-funded key, the faucet is the spike funder (holds USDC), the article merchant is the spike
 * merchant (has a trustline); the ai and files merchants are fresh keys WITHOUT trustlines, so the
 * trustlines check must fail and name them while the other checks pass. Keys stay in memory.
 * Run: pnpm --filter @penny/spike exec tsx 08-health.ts
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { Keypair } from '@stellar/stellar-sdk';
import { parseServerEnv } from '../../apps/merchants/src/env.js';
import { createApp } from '../../apps/merchants/src/server.js';
import { evidence, friendbot, keypair, loadState } from './lib/common.js';

const here = dirname(fileURLToPath(import.meta.url));
const state = loadState();
const facilitatorKp = Keypair.random();
await friendbot(facilitatorKp.publicKey());
const example = parseEnv(readFileSync(join(here, '../../.env.example'), 'utf8'));
const env = parseServerEnv({
  ...example,
  FACILITATOR_SECRET: facilitatorKp.secret(),
  FAUCET_SECRET: keypair(state, 'funder').secret(),
  MERCHANT_ARTICLE_SECRET: keypair(state, 'merchant').secret(),
  MERCHANT_AI_SECRET: Keypair.random().secret(),
  MERCHANT_FILES_SECRET: Keypair.random().secret(),
});
const res = await createApp(env).request('/health');
evidence('R4.08', { status: res.status, ...((await res.json()) as Record<string, unknown>) });
