/**
 * R2.01: fund throwaway testnet accounts, check the kit's shared contracts exist on-chain,
 * add USDC trustlines, and try to get testnet USDC from the DEX (R2.10 source question).
 * Run: pnpm --filter @penny/spike exec tsx 01-accounts.ts
 */
import { Asset, Operation, xdr } from '@stellar/stellar-sdk';
import { classicTx, evidence, friendbot, KIT, keypair, loadState, server, tokenBalance, USDC, USDC_SAC, usdc } from './lib/common.js';

const state = loadState();
const names = ['funder', 'merchant', 'facilitator', 'mppServer'] as const;
const kps = Object.fromEntries(names.map((n) => [n, keypair(state, n)])) as Record<(typeof names)[number], ReturnType<typeof keypair>>;

for (const n of names) {
  evidence('R2.01', { account: n, address: kps[n].publicKey(), friendbot: await friendbot(kps[n].publicKey()) });
}

// The kit's shared contracts: each must exist, and the account WASM must be uploaded.
for (const [label, id] of Object.entries({
  webauthnVerifier: KIT.webauthnVerifier,
  ed25519Verifier: KIT.ed25519Verifier,
  spendingLimitPolicy: KIT.spendingLimitPolicy,
  usdcSac: USDC_SAC,
})) {
  const inst = await server.getContractData(id, xdr.ScVal.scvLedgerKeyContractInstance());
  // SDK 17 XDR: unions expose .type/.value, structs expose fields as properties.
  const data = inst.val as unknown as { value: { val: { instance: { executable: { type: string; toXdr(): Uint8Array } } } } };
  const exec = data.value.val.instance.executable;
  const kind = exec.type;
  // Executable XDR = 4-byte discriminant + 32-byte WASM hash (absent for a Stellar Asset Contract).
  const raw = Buffer.from(exec.toXdr());
  const wasm = raw.length === 36 ? raw.subarray(4).toString('hex') : kind;
  evidence('R2.01', { contract: label, id, exists: true, executable: wasm, liveUntilLedger: inst.liveUntilLedgerSeq });
}
const wasm = await server.getContractWasmByHash(Buffer.from(KIT.accountWasmHash, 'hex'));
evidence('R2.01', { accountWasmHash: KIT.accountWasmHash, uploaded: wasm.length > 0, bytes: wasm.length });

// USDC trustlines (G-address merchants need one or settlement fails: ARCHITECTURE trap).
for (const n of ['funder', 'merchant', 'mppServer'] as const) {
  try {
    const hash = await classicTx(kps[n], [Operation.changeTrust({ asset: USDC }) as never]);
    evidence('R2.01', { trustline: n, tx: hash });
  } catch (e) {
    evidence('R2.01', { trustline: n, error: String(e).slice(0, 200) });
  }
}

// Try to buy 20 testnet USDC with friendbot XLM through the testnet DEX (no Horizon needed).
try {
  const hash = await classicTx(kps.funder, [
    Operation.pathPaymentStrictReceive({
      sendAsset: Asset.native(),
      sendMax: '5000',
      destination: kps.funder.publicKey(),
      destAsset: USDC,
      destAmount: '20',
      path: [],
    }) as never,
  ]);
  evidence('R2.10', { usdcSource: 'testnet DEX XLM->USDC', tx: hash });
} catch (e) {
  evidence('R2.10', { usdcSource: 'testnet DEX XLM->USDC', error: String(e).slice(0, 200) });
}
const bal = await tokenBalance(USDC_SAC, kps.funder.publicKey(), kps.funder.publicKey());
evidence('R2.01', { funderUsdc: usdc(bal) });
