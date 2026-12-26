/**
 * Asks before paying. `--max` is a ceiling either way; `--yes` skips the question for prices up to it.
 * A price over the ceiling throws rather than "declines": declining three times mutes a site for an hour,
 * and a script that raises its --max must not be locked out. Sites are never marked trusted from here.
 *
 * With a list of approved shops, any other site is refused here first, whatever the price or flags (D44).
 * Every payment from this terminal passes here, because no site is ever trusted.
 *
 * Roadmap: R8.02, R9.60 · Design: ARCHITECTURE.md §8.3
 */
import {
  DEFAULTS,
  formatUsdc,
  PennyError,
  type Amount,
  type Approver,
  type PaymentRequest,
} from '@penny/core';
import { mayPay, type ApprovedShops } from './shops.js';

export interface ApproverOptions {
  yes: boolean;
  max: Amount | undefined;
  /** The only shops that may be paid; undefined when the list is off. */
  shops?: ApprovedShops;
  /** Asks a yes/no question; undefined when nobody is at the terminal. */
  confirm: ((question: string) => Promise<boolean>) | undefined;
}

export function createApprover(opts: ApproverOptions): Approver {
  const max = opts.max ?? (opts.yes ? DEFAULTS.autoPayLimit : undefined);
  return {
    async ask(req: PaymentRequest, decision) {
      const price = `${formatUsdc(req.amount)} USDC`;
      if (!mayPay(opts.shops, req.origin)) {
        throw new PennyError(
          'USER_REJECTED',
          `${req.origin} asks ${price}, but it is not one of your approved shops. Nothing was paid. To allow it, run "stellar-pay shops add ${req.origin}" yourself.`,
        );
      }
      if (max !== undefined && req.amount > max) {
        throw new PennyError(
          'OVER_CAP',
          `${req.displayDomain} asks ${price}, above your limit of ${formatUsdc(max)} USDC for one payment. Nothing was paid. Raise it with --max.`,
        );
      }
      // A price that changed after signing is only accepted by --yes because it is still under the ceiling.
      if (opts.yes) return { approved: true, trustSite: false };
      if (opts.confirm === undefined) {
        throw new PennyError(
          'USER_REJECTED',
          `${req.displayDomain} asks ${price}. Nothing was paid: add --yes (and --max) to pay without a prompt.`,
        );
      }
      const changed = decision.reason === 'price_changed' ? 'The price changed. ' : '';
      const approved = await opts.confirm(
        `${changed}Pay ${price} to ${req.displayDomain} for ${new URL(req.resourceUrl).pathname}? [y/N] `,
      );
      return approved ? { approved: true, trustSite: false } : { approved: false };
    },
  };
}
