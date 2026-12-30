/**
 * What to do when a shop's payment service won't take this terminal's payment. Most x402 shops use a service that
 * refuses a payment with anything but the transfer in it, which rules out a wallet whose limit is OpenZeppelin's.
 * A terminal paired with `--seller` has our own limit instead, which they take (D48).
 *
 * Roadmap: R9.77, R9.86, R9.92
 */
import { PennyError } from '@penny/core';
import { loginCommand } from './config.js';

/** Undefined when there is nothing useful to add. */
export function refusalHint(e: unknown, url: string, local: boolean): string | undefined {
  if (!(e instanceof PennyError)) return undefined;
  if (e.code === 'PRICE_CHANGED')
    return 'It asks a different price now. stellar-pay stopped, because paying that too could pay twice.';
  const pair = `${loginCommand(local)} --seller ${url}`;
  if (e.code === 'WALLET_NOT_ACCEPTED')
    return `Its payment service doesn't accept this terminal's kind of limit. It does take a terminal that pays only the shops you choose: ${pair} (repeat --seller for each shop)`;
  if (e.code === 'FEE_TOO_HIGH')
    return `Its payment service won't pay this much in network fees, which can happen when a terminal hasn't paid for a while. Pairing it again fixes that: ${pair}`;
  return undefined;
}
