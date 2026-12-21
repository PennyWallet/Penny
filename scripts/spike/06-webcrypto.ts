/**
 * R2.04: the kit signs with a NON-EXTRACTABLE WebCrypto Ed25519 key through its AuthDigestSigner
 * callback (no secret bytes ever leave crypto.subtle). This is how the PWA and extension will hold
 * device keys. Adds a throwaway rule `dev:webcrypto` (cap 1 USDC/day, passkey-signed), then pays
 * 0.01 USDC with the WebCrypto key and checks the policy counted it.
 * Run: pnpm --filter @penny/spike exec tsx 06-webcrypto.ts
 */
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Address, Contract, nativeToScVal, Operation, rpc, TransactionBuilder } from '@stellar/stellar-sdk';
import {
  type AuthDigestSigner,
  createCallContractContext,
  createEd25519Signer,
  createSpendingLimitParams,
  KNOWN_AUTH_DIGEST_SCHEMES,
  LEDGERS_PER_DAY,
  signAuthEntryWithSigners,
} from 'smart-account-kit';
import { evidence, KIT, keypair, loadState, PASSPHRASE, server, spendingLimitData, submit, USDC_SAC, usdc } from './lib/common.js';
import { makeKit } from './lib/kit.js';

const subtle = webcrypto.subtle;
const digestScheme = KNOWN_AUTH_DIGEST_SCHEMES[KIT.accountWasmHash];
if (!digestScheme) throw new Error('unknown auth digest scheme for the account WASM');
const state = loadState();
const contractId = String(state.contractId);
const funder = keypair(state, 'funder');
const merchant = keypair(state, 'merchant');

// 1. Non-extractable key: private half cannot be exported, only used through sign().
const pair = (await subtle.generateKey({ name: 'Ed25519' }, false, ['sign', 'verify'])) as unknown as webcrypto.CryptoKeyPair;
const rawPublic = Buffer.from(await subtle.exportKey('raw', pair.publicKey));
const exportBlocked = await subtle.exportKey('pkcs8', pair.privateKey).then(
  () => false,
  () => true,
);
evidence('R2.04', { extractable: pair.privateKey.extractable, privateExportBlocked: exportBlocked, publicKeyBytes: rawPublic.length });

// 2. Register it as a device rule (admin path = passkey).
if (!state.kitCredentials) {
  // Wallet was created (R2.02) before the spike persisted kit storage: rebuild its birth record from
  // the on-chain deploy transaction. The kit re-verifies it against the chain on connect.
  // The deploy hash was recorded as R2.02 evidence.
  const lines = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '.state', 'evidence.jsonl'), 'utf8').trim().split('\n');
  const birth = lines.map((l) => JSON.parse(l) as { step: string; contractId?: string; tx?: string; success?: boolean }).find((e) => e.step === 'R2.02' && e.contractId === contractId && e.success && e.tx);
  if (!birth?.tx) throw new Error('no R2.02 deploy evidence for this wallet');
  const deployTx = birth.tx;
  const tx = await server.getTransaction(deployTx);
  if (tx.status !== 'SUCCESS') throw new Error(`deploy tx not found: ${tx.status}`);
  const pk = state.passkey as { publicKeyRaw: string };
  state.kitCredentials = [
    {
      credentialId: String(state.credentialId),
      publicKey: pk.publicKeyRaw,
      contractId,
      createdAt: Date.now(),
      deploymentStatus: 'deployed',
      birthWasmHash: KIT.accountWasmHash,
      creationTransactionHash: deployTx,
      deploymentTransactionHash: deployTx,
      creationLedger: tx.ledger,
    },
  ];
}
const { kit } = await makeKit(state, { relayer: false, deployer: funder });
await kit.connectWallet({ contractId, credentialId: String(state.credentialId) });
const addTx = await kit.rules.add(
  createCallContractContext(USDC_SAC),
  'dev:webcrypto',
  [createEd25519Signer(KIT.ed25519Verifier, rawPublic)],
  new Map([[KIT.spendingLimitPolicy, kit.convertPolicyParams('spending_limit', createSpendingLimitParams(10_000_000n, LEDGERS_PER_DAY))]]),
);
const added = await kit.signAndSubmitAdmin(addTx);
if (!added.success) throw new Error(`add rule failed: ${added.error.message}`);
const ruleId = (addTx.result as { id: number }).id;
evidence('R2.04', { addRule: 'dev:webcrypto', ruleId, cap: '1 USDC/day', tx: added.hash });

// 3. The callback signer: the kit hands us the 32-byte auth digest; WebCrypto signs it.
const webCryptoSigner: AuthDigestSigner = {
  signer: { tag: 'External', values: [KIT.ed25519Verifier, rawPublic] } as AuthDigestSigner['signer'],
  signAuthDigest: async (digest: Buffer) => Buffer.from(await subtle.sign({ name: 'Ed25519' }, pair.privateKey, new Uint8Array(digest))),
};

// 4. Pay 0.01 USDC from the smart account through dev:webcrypto.
const amount = 100_000n;
const args = [new Address(contractId).toScVal(), new Address(merchant.publicKey()).toScVal(), nativeToScVal(amount, { type: 'i128' })];
const draft = new TransactionBuilder(await server.getAccount(funder.publicKey()), { fee: '100', networkPassphrase: PASSPHRASE })
  .addOperation(new Contract(USDC_SAC).call('transfer', ...args))
  .setTimeout(120)
  .build();
const rec = await server.simulateTransaction(draft);
if (rpc.Api.isSimulationError(rec) || !rec.result) throw new Error('recording simulation failed');
const latest = await server.getLatestLedger();
const auth = await Promise.all(
  rec.result.auth.map((entry) =>
    signAuthEntryWithSigners(entry, [webCryptoSigner], {
      networkPassphrase: PASSPHRASE,
      authDigestScheme: digestScheme,
      contextRuleIds: [ruleId],
      expiration: latest.sequence + 60,
    }),
  ),
);
const unsigned = new TransactionBuilder(await server.getAccount(funder.publicKey()), { fee: '100', networkPassphrase: PASSPHRASE })
  .addOperation(Operation.invokeContractFunction({ contract: USDC_SAC, function: 'transfer', args, auth }))
  .setTimeout(120)
  .build();
const prepared = await server.prepareTransaction(unsigned);
prepared.sign(funder);
const result = await submit(prepared);
const policy = await spendingLimitData(KIT.spendingLimitPolicy, ruleId, contractId, funder.publicKey());
evidence('R2.04', { payment: usdc(amount), tx: result.txHash, status: result.status, policyTotalSpent: usdc(policy.cached_total_spent) });
