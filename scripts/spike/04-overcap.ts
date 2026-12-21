/**
 * R2.07: an over-cap payment fails ON-CHAIN, not just in the client.
 * 1. Enforcing simulation of an over-cap transfer (shows the policy's decoded error).
 * 2. Submit it anyway, skipping preflight, with resources borrowed from a small valid transfer,
 *    so the network itself runs __check_auth and the policy rejects it. Records the failing tx.
 * Run: pnpm --filter @penny/spike exec tsx 04-overcap.ts [amountUsdc=5]
 */
import { Address, Contract, nativeToScVal, Operation, rpc, SorobanDataBuilder, TransactionBuilder, xdr } from '@stellar/stellar-sdk';
import { decodeContractError, Ed25519Signer, KNOWN_AUTH_DIGEST_SCHEMES, signAuthEntryWithSigners } from 'smart-account-kit';
import { evidence, KIT, keypair, loadState, PASSPHRASE, server, spendingLimitData, USDC_SAC, usdc } from './lib/common.js';

const amountUsdc = BigInt(process.argv[2] ?? '5');
const state = loadState();
const contractId = String(state.contractId);
const ruleId = Number(state.devRuleId);
const funder = keypair(state, 'funder');
const merchant = keypair(state, 'merchant');
const device = Ed25519Signer.fromSecret(keypair(state, 'deviceWeb').secret(), KIT.ed25519Verifier);
const scheme = KNOWN_AUTH_DIGEST_SCHEMES[KIT.accountWasmHash];
if (!scheme) throw new Error('unknown digest scheme');
const digestScheme = scheme;

const before = await spendingLimitData(KIT.spendingLimitPolicy, ruleId, contractId, funder.publicKey());
// CONTROL=1: same forced-submit method with 0.01 USDC (under the cap); it must succeed, which proves
// the over-cap failure comes from the policy and not from the borrowed resources.
const overAmount = process.env.CONTROL === '1' ? 100_000n : amountUsdc * 10_000_000n;
evidence('R2.07', { capRemaining: usdc(before.spending_limit - before.cached_total_spent), attempting: usdc(overAmount) });

const transferArgs = (amount: bigint) => [new Address(contractId).toScVal(), new Address(merchant.publicKey()).toScVal(), nativeToScVal(amount, { type: 'i128' })];

/** Builds a transfer whose auth entry is signed by the device key under rule dev:web. */
async function signedTransfer(amount: bigint) {
  const account = await server.getAccount(funder.publicKey());
  const draft = new TransactionBuilder(account, { fee: '100', networkPassphrase: PASSPHRASE })
    .addOperation(new Contract(USDC_SAC).call('transfer', ...transferArgs(amount)))
    .setTimeout(120)
    .build();
  // Recording-mode simulation returns the unsigned auth entry (it does not run __check_auth).
  const rec = await server.simulateTransaction(draft);
  if (rpc.Api.isSimulationError(rec) || !rec.result) throw new Error(`recording sim failed: ${rpc.Api.isSimulationError(rec) ? rec.error : 'no result'}`);
  const latest = await server.getLatestLedger();
  const signed = await Promise.all(
    rec.result.auth.map((entry) =>
      signAuthEntryWithSigners(entry, [device], {
        networkPassphrase: PASSPHRASE,
        authDigestScheme: digestScheme,
        contextRuleIds: [ruleId],
        expiration: latest.sequence + 100,
      }),
    ),
  );
  const fresh = await server.getAccount(funder.publicKey());
  const op = () => Operation.invokeContractFunction({ contract: USDC_SAC, function: 'transfer', args: transferArgs(amount), auth: signed });
  const tx = new TransactionBuilder(fresh, { fee: '100', networkPassphrase: PASSPHRASE }).addOperation(op()).setTimeout(120).build();
  return { tx, op, rec };
}

// 1. Enforcing simulation of the over-cap transfer.
const over = await signedTransfer(overAmount);
const overSim = await server.simulateTransaction(over.tx);
const simError = rpc.Api.isSimulationError(overSim) ? overSim.error : null;
const decodedSim = simError ? decodeContractError(simError) : null;
evidence('R2.07', {
  enforcingSimulation: simError ? 'rejected' : 'passed (unexpected)',
  contractError: decodedSim ? `${decodedSim.contractErrorName} (#${decodedSim.contractCode}, ${decodedSim.family})` : null,
  raw: simError ? simError.slice(0, 160) : null,
});

// 2. Submit it anyway: resources from a valid small transfer (same ledger entries), no preflight.
const small = await signedTransfer(1n);
const smallSim = await server.simulateTransaction(small.tx);
if (rpc.Api.isSimulationError(smallSim)) throw new Error(`small sim failed: ${smallSim.error}`);
// Footprint = the small transfer's enforcing footprint (account, verifier, policy entries)
// + the over-cap transfer's own recording footprint (its auth nonce key). Deduplicated.
const smallData = smallSim.transactionData.build();
const overRec = over.rec as rpc.Api.SimulateTransactionSuccessResponse;
const overData = overRec.transactionData.build();
const fp = (d: xdr.SorobanTransactionData) => (d as unknown as { resources: { footprint: { readOnly: xdr.LedgerKey[]; readWrite: xdr.LedgerKey[] } } }).resources.footprint;
const key = (k: xdr.LedgerKey) => Buffer.from(k.toXdr()).toString('base64');
const readWrite = new Map<string, xdr.LedgerKey>();
for (const k of [...fp(smallData).readWrite, ...fp(overData).readWrite]) readWrite.set(key(k), k);
const readOnly = new Map<string, xdr.LedgerKey>();
for (const k of [...fp(smallData).readOnly, ...fp(overData).readOnly]) if (!readWrite.has(key(k))) readOnly.set(key(k), k);
const smallRes = (smallData as unknown as { resources: { instructions: number; diskReadBytes: number; writeBytes: number } }).resources;
const data = new SorobanDataBuilder(smallData)
  .setFootprint([...readOnly.values()], [...readWrite.values()])
  .setResources(Math.min(smallRes.instructions * 2, 100_000_000), smallRes.diskReadBytes * 2 + 10_000, smallRes.writeBytes * 2 + 10_000)
  .setResourceFee(BigInt(smallSim.minResourceFee) * 3n)
  .build();
const fresh = await server.getAccount(funder.publicKey());
const forcedTx = new TransactionBuilder(fresh, {
  fee: String(Number(smallSim.minResourceFee) * 3 + 100_000),
  networkPassphrase: PASSPHRASE,
  sorobanData: data,
})
  .addOperation(over.op())
  .setTimeout(120)
  .build();
forcedTx.sign(funder);
const sent = await server.sendTransaction(forcedTx);
let onChain: Record<string, unknown> = { sendStatus: sent.status, tx: sent.hash };
if (sent.status === 'PENDING') {
  const final = await server.pollTransaction(sent.hash, { attempts: 30 });
  onChain = { ...onChain, finalStatus: final.status, ledger: 'ledger' in final ? final.ledger : undefined };
  if (final.status === 'FAILED') {
    // Decode the contract error from the failed transaction's diagnostic events, if any.
    const diag = (final as { diagnosticEventsXdr?: Array<{ toXdr(f: 'base64'): string }> }).diagnosticEventsXdr ?? [];
    const joined = diag.map((d) => { try { return xdr.DiagnosticEvent.fromXdr(d.toXdr('base64'), 'base64').toString(); } catch { return ''; } }).join(' ');
    const m = joined.match(/#(\d{4})/);
    const decoded = m ? decodeContractError(`Error(Contract, #${m[1]})`) : null;
    onChain.contractError = decoded ? `${decoded.contractErrorName} (#${decoded.contractCode})` : 'not decoded (see explorer)';
  }
} else if (sent.status === 'ERROR') {
  onChain.error = sent.errorResult ? Buffer.from(sent.errorResult.toXdr()).toString('base64') : 'n/a';
}
evidence('R2.07', { forcedSubmit: onChain, control: process.env.CONTROL === '1' });

const after = await spendingLimitData(KIT.spendingLimitPolicy, ruleId, contractId, funder.publicKey());
evidence('R2.07', { policyTotalSpentAfter: usdc(after.cached_total_spent), unchanged: after.cached_total_spent === before.cached_total_spent });
