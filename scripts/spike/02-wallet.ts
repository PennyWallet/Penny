/**
 * R2.02: create a passkey smart account through the SDF testnet relayer (fee-sponsored).
 * R2.03: add rule dev:web = CallContract(USDC SAC) + Ed25519 device signer + spending limit
 *        (5 USDC per LEDGERS_PER_DAY), then read the policy state back (V2).
 * Run: pnpm --filter @penny/spike exec tsx 02-wallet.ts
 */
import {
  createCallContractContext,
  createEd25519Signer,
  createSpendingLimitParams,
  Ed25519Signer,
  LEDGERS_PER_DAY,
} from 'smart-account-kit';
import { evidence, KIT, keypair, loadState, saveState, tokenBalance, USDC_SAC, usdc } from './lib/common.js';
import { makeKit, rememberPasskey, sacTransferFromG } from './lib/kit.js';

const CAP = 50_000_000n; // 5 USDC per day, the web/extension default (PRD)
const state = loadState();
const funder = keypair(state, 'funder');
const device = keypair(state, 'deviceWeb');
// The SDF relayer proxy timed out from this machine on 2026-12-21 (see spike notes), so the
// spike deploys with a dedicated funded deployer through RPC. RELAYER=1 retries the relayer.
const useRelayer = process.env.RELAYER === '1';
const { kit, passkey } = await makeKit(state, useRelayer ? { relayer: true } : { relayer: false, deployer: funder });

// R2.02: deploy through the relayer.
if (!state.contractId) {
  const created = await kit.createWallet('Penny spike', 'spike@penny.test', { autoSubmit: true });
  rememberPasskey(state, passkey);
  const submit = (created as { submitResult?: { success: boolean; hash?: string; error?: { message: string } } }).submitResult;
  evidence('R2.02', {
    contractId: created.contractId,
    via: useRelayer ? 'relayer' : 'dedicated deployer (rpc)',
    success: submit?.success ?? null,
    tx: submit?.hash ?? null,
    error: submit?.success === false ? submit.error?.message : undefined,
  });
  if (submit && !submit.success) process.exit(1);
  state.contractId = created.contractId;
  state.credentialId = created.credentialId;
  saveState(state);
} else {
  await kit.connectWallet({ contractId: String(state.contractId), credentialId: String(state.credentialId) });
}
const contractId = String(state.contractId);

// Fund the smart account with 10 USDC from the funder (G -> C transfer).
const before = await tokenBalance(USDC_SAC, contractId, funder.publicKey());
if (before < 10_000_000n) {
  const tx = await sacTransferFromG(USDC_SAC, funder, contractId, 100_000_000n);
  evidence('R2.02', { fundedSmartAccount: '10 USDC', tx });
}
evidence('R2.02', { smartAccountUsdc: usdc(await tokenBalance(USDC_SAC, contractId, funder.publicKey())) });

// R2.03: add the device rule, signed by the passkey (admin path).
if (state.devRuleId === undefined) {
  const devSigner = createEd25519Signer(KIT.ed25519Verifier, Ed25519Signer.fromSecret(device.secret(), KIT.ed25519Verifier).publicKey);
  const policyParams = kit.convertPolicyParams('spending_limit', createSpendingLimitParams(CAP, LEDGERS_PER_DAY));
  const addTx = await kit.rules.add(
    createCallContractContext(USDC_SAC),
    'dev:web',
    [devSigner],
    new Map([[KIT.spendingLimitPolicy, policyParams]]),
  );
  const res = await kit.signAndSubmitAdmin(addTx);
  if (!res.success) {
    evidence('R2.03', { addRule: 'failed', error: res.error.message, code: res.error.code });
    process.exit(1);
  }
  const ruleId = (addTx.result as { id: number }).id;
  evidence('R2.03', { addRule: 'dev:web', ruleId, tx: res.hash, cap: usdc(CAP), periodLedgers: LEDGERS_PER_DAY });
  state.devRuleId = ruleId;
  saveState(state);
}

// V2: read the policy state for the rule.
const spending = kit.policyClients.spendingLimit(KIT.spendingLimitPolicy);
const data = await spending.getSpendingLimitData(Number(state.devRuleId));
evidence('R2.03', {
  policyRead: true,
  spendingLimit: usdc(data.spending_limit),
  periodLedgers: data.period_ledgers,
  cachedTotalSpent: usdc(data.cached_total_spent),
  historyEntries: data.spending_history.length,
});
