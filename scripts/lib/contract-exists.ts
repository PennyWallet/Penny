/**
 * Does a contract exist on-chain? Only the SDK's own "not found" answer (`{ code: 404 }`) is a no: an unreachable
 * RPC must surface as that, not as "SDF redeployed the contract".
 *
 * Roadmap: R4.01, R9.16
 */
import { xdr, type rpc } from '@stellar/stellar-sdk';

export async function contractExists(
  server: Pick<rpc.Server, 'getContractData'>,
  id: string,
): Promise<boolean> {
  try {
    await server.getContractData(id, xdr.ScVal.scvLedgerKeyContractInstance());
    return true;
  } catch (e) {
    if (typeof e === 'object' && e !== null && 'code' in e && e.code === 404) return false;
    throw e;
  }
}
