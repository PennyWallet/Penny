/**
 * Adds an on-chain rule for a device key that was generated somewhere else (for example in the PWA's own
 * IndexedDB, so the private half never leaves the browser), using the spike wallet's soft passkey. Prints the
 * rule id to record on the device. Used to check /pay in a real browser without approving a system passkey
 * prompt (R5.06). Testnet only; 1 USDC/day.
 *
 * Run: pnpm --filter @penny/scripts exec tsx spike/12-add-device.ts <G… public key> [rule-name]
 */
import { StrKey } from '@stellar/stellar-sdk';
import { createCallContractContext, createEd25519Signer, createSpendingLimitParams, LEDGERS_PER_DAY } from 'smart-account-kit';
import { evidence, KIT, keypair, loadState, USDC_SAC } from './lib/common.js';
import { makeKit } from './lib/kit.js';

const [publicKey, name = 'dev:r506'] = process.argv.slice(2);
if (publicKey === undefined || !StrKey.isValidEd25519PublicKey(publicKey)) {
  throw new Error('usage: 12-add-device.ts <G… public key> [rule-name]');
}
const state = loadState();
if (!state.contractId || !state.kitCredentials) throw new Error('run 02-wallet.ts and 06-webcrypto.ts first');
const contractId = String(state.contractId);

const { kit } = await makeKit(state, { relayer: false, deployer: keypair(state, 'funder') });
await kit.connectWallet({ contractId, credentialId: String(state.credentialId) });
const tx = await kit.rules.add(
  createCallContractContext(USDC_SAC),
  name,
  [createEd25519Signer(KIT.ed25519Verifier, Buffer.from(StrKey.decodeEd25519PublicKey(publicKey)))],
  new Map([
    [KIT.spendingLimitPolicy, kit.convertPolicyParams('spending_limit', createSpendingLimitParams(10_000_000n, LEDGERS_PER_DAY))],
  ]),
);
const sent = await kit.signAndSubmitAdmin(tx);
if (!sent.success) throw new Error(`add rule failed: ${sent.error.message}`);
const ruleId = (tx.result as { id: number }).id;
evidence('R5.06', { wallet: contractId, rule: name, ruleId, cap: '1 USDC/day', tx: sent.hash });
console.log(JSON.stringify({ wallet: contractId, ruleId, tx: sent.hash }));
