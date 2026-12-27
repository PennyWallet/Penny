/**
 * Asks before paying. `--max` is a ceiling either way; `--yes` skips the question for prices up to it.
 * A price over the ceiling throws rather than "declines": declining three times mutes a site for an hour,
 * and a script that raises its --max must not be locked out. Sites are never marked trusted from here.
 *
 * With a list of approved shops, any other site is refused here first, whatever the price or flags (D44).
 * Every payment from this terminal passes here, because no site is ever trusted. Sellers approved when pairing are
 * enforced by the chain (D47); checking them here too gives a clear answer before anything is signed.
 *
 * Roadmap: R8.02, R9.60, R8.01 · Design: ARCHITECTURE.md §8.3
 */
import {
  DEFAULTS,
  formatUsdc,
  PennyError,
  type Amount,
  type ApprovedSeller,
  type Approver,
  type PaymentRequest,
} from '@penny/core';
import { mayPay, type ApprovedShops } from './shops.js';

export interface ApproverOptions {
  yes: boolean;
  max: Amount | undefined;
  /** The only shops that may be paid; undefined when the list is off. */
  shops?: ApprovedShops;
  /** The only sellers the chain lets this terminal pay; undefined when it may pay any. */
  sellers?: readonly ApprovedSeller[] | undefined;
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
      if (opts.sellers !== undefined && !opts.sellers.some((s) => s.address === req.payTo)) {
        throw new PennyError(
          'USER_REJECTED',
          `${req.displayDomain} asks ${price} for ${req.payTo}, which is not one of the sellers you approved for this terminal. Nothing was paid. To change them, pair again with login --seller.`,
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
