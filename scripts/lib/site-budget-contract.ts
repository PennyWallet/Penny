/**
 * Puts our seller policy (contracts/site-budget) on testnet for `pnpm run setup`. It starts from the hash of the
 * contract's code, never from the address of an earlier deployment: after a testnet reset the code is uploaded
 * again from a local build, and only a build with exactly this hash is accepted.
 *
 * Roadmap: R8.01 · Req: L8 · Design: Decision.md D46, D47
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import {
  Address,
  Contract,
  Operation,
  rpc,
  scValToNative,
  SorobanDataBuilder,
  TransactionBuilder,
  xdr,
  type Keypair,
} from '@stellar/stellar-sdk';

/** SHA-256 of the WASM built from contracts/site-budget. Changes whenever the contract does. */
export const SITE_BUDGET_WASM_HASH =
  '924dcfe86a16e73c53517e3d90d51ddf9abd4664802e500ee18295df86aa912c';
const RENT_LEDGERS = 30 * 17_280;

/** The local build, if it is this exact contract. */
export function localBuild(path: string): Buffer | undefined {
  if (!existsSync(path)) return undefined;
  const wasm = readFileSync(path);
  return createHash('sha256').update(wasm).digest('hex') === SITE_BUDGET_WASM_HASH
    ? wasm
    : undefined;
}

export function siteBudgetDeployer(server: rpc.Server, payer: Keypair, networkPassphrase: string) {
  const hash = Buffer.from(SITE_BUDGET_WASM_HASH, 'hex');
  const codeKey = xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash }));

  const send = async (op: xdr.Operation, sorobanData?: xdr.SorobanTransactionData) => {
    const draft = new TransactionBuilder(await server.getAccount(payer.publicKey()), {
      fee: '1000000',
      networkPassphrase,
      ...(sorobanData && { sorobanData }),
    })
      .addOperation(op)
      .setTimeout(60)
      .build();
    const tx = await server.prepareTransaction(draft);
    tx.sign(payer);
    const sent = await server.sendTransaction(tx);
    const done = await server.pollTransaction(sent.hash, { attempts: 30 });
    if (done.status !== rpc.Api.GetTransactionStatus.SUCCESS)
      throw new Error(`transaction ${sent.hash}: ${done.status}`);
    return done;
  };

  return {
    hasCode: async (): Promise<boolean> =>
      (await server.getLedgerEntries(codeKey)).entries.length > 0,
    upload: async (wasm: Buffer): Promise<void> => {
      await send(Operation.uploadContractWasm({ wasm }));
    },
    create: async (): Promise<string> => {
      const made = await send(
        Operation.createCustomContract({
          address: new Address(payer.publicKey()),
          wasmHash: hash,
        }),
      );
      const id = made.returnValue === undefined ? '' : String(scValToNative(made.returnValue));
      if (!id.startsWith('C')) throw new Error('the network returned no contract address');
      return id;
    },
    /** The contract never pays its own rent (D46), so setup keeps it and its code alive for 30 days. */
    payRent: async (id: string): Promise<void> => {
      const keep = new SorobanDataBuilder()
        .setReadOnly([new Contract(id).getFootprint(), codeKey])
        .build();
      await send(Operation.extendFootprintTtl({ extendTo: RENT_LEDGERS }), keep);
    },
  };
}
