/**
 * Tells a refusal by the wallet's own on-chain rules (daily limit, approved sellers) apart from any other failure to
 * sign. The account answers `Error(Auth, InvalidAction)` for every such refusal and doesn't say which rule it was.
 *
 * Roadmap: R9.69 · Req: L1, L8
 */
export function refusedByChain(e: unknown): boolean {
  for (let c: unknown = e, i = 0; c instanceof Error && i < 6; c = c.cause, i++)
    if (c.message.includes('Error(Auth, InvalidAction)')) return true;
  return false;
}
