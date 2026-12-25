/**
 * fetch() that follows redirects itself, because the built-in one takes custom headers (`X-Api-Key`) along to
 * whatever site a redirect names. Here another origin gets only harmless headers. A payment is never forwarded
 * to another site either. Node only: browsers hide where a redirect leads.
 *
 * Roadmap: R9.38 · Design: Decision.md D39
 */
import { headersForOtherSite, sameOrigin } from '@penny/core';

const REDIRECTS: ReadonlySet<number> = new Set([301, 302, 303, 307, 308]);
const MAX_REDIRECTS = 20;

export async function fetchFollowing(
  input: string,
  init: RequestInit = {},
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  let url = input;
  let { method = 'GET', body } = init;
  let headers = new Headers(init.headers);
  for (let hops = 0; ; hops++) {
    const res = await fetcher(url, {
      ...init,
      method,
      headers,
      body: body ?? null,
      redirect: 'manual',
    });
    const location = REDIRECTS.has(res.status) ? res.headers.get('location') : null;
    if (location === null) return res;
    await res.body?.cancel();
    if (hops === MAX_REDIRECTS) throw new TypeError('Too many redirects');
    const next = new URL(location, url);
    if (!/^https?:$/.test(next.protocol)) throw new TypeError('Redirected to a non-web address');
    const post = method.toUpperCase() === 'POST';
    // As browsers do: these turn into a plain GET without the body.
    if ((res.status === 303 && method.toUpperCase() !== 'HEAD') || (res.status < 303 && post)) {
      method = 'GET';
      body = null;
      headers.delete('content-type');
    }
    if (!sameOrigin(url, next.href)) {
      const type = headers.get('content-type');
      headers = headersForOtherSite(headers);
      if (type !== null) headers.set('content-type', type);
    }
    url = next.href;
  }
}
