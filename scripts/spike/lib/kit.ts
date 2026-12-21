/** Builds a SmartAccountKit for the spike, driven by the software passkey. */
import { Address, Contract, nativeToScVal, TransactionBuilder, type Keypair } from '@stellar/stellar-sdk';
import { MemoryStorage, SmartAccountKit, type StoredCredential } from 'smart-account-kit';
import { KIT, PASSPHRASE, PWA_ORIGIN, RPC_URL, saveState, server, submit, type SpikeState } from './common.js';
import { SoftPasskey, type SoftPasskeyState } from './soft-passkey.js';

type SavedCredential = Omit<StoredCredential, 'publicKey'> & { publicKey: string };

/**
 * The kit only reconnects a wallet if it still holds the credential record written by createWallet
 * (or an indexer vouches for the wallet's birth). MemoryStorage loses it when the process exits, so
 * the spike mirrors the kit's credentials into .state (the PWA will use IndexedDB for this).
 */
class PersistentStorage extends MemoryStorage {
  constructor(private readonly state: SpikeState) {
    super();
  }
  async load(): Promise<void> {
    for (const c of (this.state.kitCredentials as SavedCredential[] | undefined) ?? []) {
      await super.save({ ...c, publicKey: Buffer.from(c.publicKey, 'base64') });
    }
  }
  private async persist(): Promise<void> {
    const all = await super.getAll();
    this.state.kitCredentials = all.map((c) => ({ ...c, publicKey: Buffer.from(c.publicKey).toString('base64') }));
    saveState(this.state);
  }
  override async save(credential: StoredCredential): Promise<void> {
    await super.save(credential);
    await this.persist();
  }
  override async update(id: string, updates: Parameters<MemoryStorage['update']>[1]): Promise<void> {
    await super.update(id, updates);
    await this.persist();
  }
}

/**
 * relayer: submit through the SDF testnet relayer proxy (fee-sponsored, shared deployer).
 * deployer: a dedicated, funded deployer we control (never the kit's public shared deployer).
 */
export async function makeKit(
  state: SpikeState,
  opts: { relayer: boolean; deployer?: Keypair },
): Promise<{ kit: SmartAccountKit; passkey: SoftPasskey }> {
  const storage = new PersistentStorage(state);
  await storage.load();
  const passkey = new SoftPasskey(PWA_ORIGIN, (state.passkey as SoftPasskeyState | undefined) ?? null);
  const kit = new SmartAccountKit({
    rpcUrl: RPC_URL,
    networkPassphrase: PASSPHRASE,
    accountWasmHash: KIT.accountWasmHash,
    webauthnVerifierAddress: KIT.webauthnVerifier,
    ed25519VerifierAddress: KIT.ed25519Verifier,
    rpId: 'localhost',
    allowedOrigins: [PWA_ORIGIN],
    storage,
    webAuthn: passkey.api as never,
    // Horizon testnet was down during the spike; birth verification must not depend on it.
    horizonUrl: false,
    ...(opts.relayer ? { relayerUrl: KIT.relayerUrl } : {}),
    ...(opts.deployer ? { deployerSecret: opts.deployer.secret() } : {}),
  });
  return { kit, passkey };
}

export function rememberPasskey(state: SpikeState, passkey: SoftPasskey): void {
  state.passkey = passkey.exportState();
  saveState(state);
}

/** SEP-41 transfer from a G-account (source-account auth), e.g. to fund the smart account. */
export async function sacTransferFromG(token: string, from: Keypair, to: string, amount: bigint): Promise<string> {
  const account = await server.getAccount(from.publicKey());
  const tx = new TransactionBuilder(account, { fee: '1000000', networkPassphrase: PASSPHRASE })
    .addOperation(
      new Contract(token).call(
        'transfer',
        new Address(from.publicKey()).toScVal(),
        new Address(to).toScVal(),
        nativeToScVal(amount, { type: 'i128' }),
      ),
    )
    .setTimeout(60)
    .build();
  const prepared = await server.prepareTransaction(tx);
  prepared.sign(from);
  return (await submit(prepared)).txHash;
}
