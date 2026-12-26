/**
 * The shops this terminal may pay (D44). No list means any site, as before the list existed. An empty list
 * means none, so removing the last shop never quietly allows every site again.
 * This is a check in this program, not on-chain: the daily limit is what holds if the key is copied.
 *
 * Roadmap: R9.60 · Req: S8 · Design: Decision.md D44
 */
import { PennyError } from '@penny/core';

/** Site origins like `https://shop.example`; undefined when the list is off. */
export type ApprovedShops = readonly string[] | undefined;

/** The site a typed address belongs to. Without http:// or https:// it means https. */
export function shopOrigin(text: string): string {
  const typed = text.trim();
  const url = /^[a-z][a-z\d+.-]*:\/\//i.test(typed) ? typed : `https://${typed}`;
  if (typed !== '' && URL.canParse(url)) {
    const { origin, protocol } = new URL(url);
    if (protocol === 'https:' || protocol === 'http:') return origin;
  }
  throw new PennyError('INVALID_REQUEST', `Not a web address: ${text}`);
}

/** Exact match on scheme, host and port: a subdomain or a lookalike is another shop. */
export const mayPay = (shops: ApprovedShops, origin: string): boolean =>
  shops === undefined || shops.includes(origin);

export const withShop = (shops: ApprovedShops, origin: string): string[] =>
  [...new Set([...(shops ?? []), origin])].sort();

export const withoutShop = (shops: ApprovedShops, origin: string): string[] | undefined =>
  shops?.filter((s) => s !== origin);
