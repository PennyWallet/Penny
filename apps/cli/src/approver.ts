/**
 * Asks before paying. `--max` is a ceiling either way; `--yes` skips the question for prices up to it.
 * A price over the ceiling throws rather than "declines": declining three times mutes a site for an hour,
 * and a script that raises its --max must not be locked out. Sites are never marked trusted from here.
 *
 * Roadmap: R8.02 · Design: ARCHITECTURE.md §8.3
 */
import {
  DEFAULTS,
  formatUsdc,
  PennyError,
  type Amount,
  type Approver,
  type PaymentRequest,
} from '@penny/core';

export interface ApproverOptions {
  yes: boolean;
  max: Amount | undefined;
  /** Asks a yes/no question; undefined when nobody is at the terminal. */
  confirm: ((question: string) => Promise<boolean>) | undefined;
}

export function createApprover(opts: ApproverOptions): Approver {
  const max = opts.max ?? (opts.yes ? DEFAULTS.autoPayLimit : undefined);
  return {
    async ask(req: PaymentRequest, decision) {
      const price = `${formatUsdc(req.amount)} USDC`;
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
