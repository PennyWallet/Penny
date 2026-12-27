/**
 * What the user types when the web app can't reach this terminal: the wallet's address and the rule's number.
 * Each is checked as it's typed, because a seller's address is on the same screen and looks much the same.
 *
 * Roadmap: R9.70 · Req: L2
 */

/** Why this can't be the wallet, or undefined if it could be. The chain is still the real check. */
export function walletProblem(text: string): string | undefined {
  const wallet = text.trim();
  if (/^C[A-Z2-7]{55}$/.test(wallet)) return undefined;
  if (/^G[A-Z2-7]{55}$/.test(wallet))
    return "That address starts with G, so it's a seller or a device, not your wallet. Copy the one under Wallet in the web app; it starts with C.";
  if (/^\d+$/.test(wallet))
    return 'That looks like the rule number, which comes next. First paste the address under Wallet in the web app; it starts with C.';
  return "That isn't a wallet address. Copy the one under Wallet in the web app; it starts with C and has 56 characters.";
}

/** Why this can't be the rule number, or undefined if it could be. */
export function ruleProblem(text: string): string | undefined {
  return /^\d{1,9}$/.test(text.trim())
    ? undefined
    : 'The rule is a number. The web app shows it after "Rule" when the device is paired.';
}
