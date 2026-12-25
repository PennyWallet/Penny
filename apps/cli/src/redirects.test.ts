/**
 * Redirects on two real local servers: what the second site gets to see.
 *
 * Roadmap: R9.38
 */
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { fetchFollowing } from './redirects.js';

interface Seen {
  method: string | undefined;
  headers: IncomingMessage['headers'];
  body: string;
}
const servers: Server[] = [];
let seen: Seen[] = [];
let first = '';
let other = '';

async function serve(answer: (path: string) => [number, string?]): Promise<string> {
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (c: Buffer) => (body += c.toString()));
    req.on('end', () => {
      seen.push({ method: req.method, headers: req.headers, body });
      const [status, location] = answer(req.url ?? '/');
      res.writeHead(status, location === undefined ? {} : { Location: location });
      res.end('ok');
    });
  });
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

beforeAll(async () => {
  other = await serve(() => [200]);
  first = await serve((path) => {
    if (path === '/away') return [302, `${other}/x`];
    if (path === '/away307') return [307, `${other}/x`];
    if (path === '/near') return [302, '/end'];
    if (path === '/loop') return [302, '/loop'];
    if (path === '/file') return [302, 'file:///etc/hosts'];
    return [200];
  });
});
beforeEach(() => {
  seen = [];
});
afterAll(() => {
  for (const s of servers) s.close();
});

const HEADERS = { 'X-Api-Key': 'abc', Authorization: 'Bearer abc', Accept: 'text/csv' };

describe('fetchFollowing', () => {
  it('gives another site only harmless headers, and reports the final address', async () => {
    const res = await fetchFollowing(`${first}/away`, { headers: HEADERS });
    expect(res.url).toBe(`${other}/x`);
    expect(seen[1]?.headers).toMatchObject({ accept: 'text/csv' });
    expect(seen[1]?.headers['x-api-key']).toBeUndefined();
    expect(seen[1]?.headers.authorization).toBeUndefined();
  });

  it('keeps them on the same site', async () => {
    await fetchFollowing(`${first}/near`, { headers: HEADERS });
    expect(seen[1]?.headers).toMatchObject({ 'x-api-key': 'abc', authorization: 'Bearer abc' });
  });

  it('turns a redirected POST into a GET on 302 and repeats it on 307, as browsers do', async () => {
    const post = { method: 'POST', body: 'a=1', headers: { 'Content-Type': 'text/plain' } };
    await fetchFollowing(`${first}/away`, post);
    expect(seen[1]).toMatchObject({ method: 'GET', body: '' });
    seen = [];
    await fetchFollowing(`${first}/away307`, post);
    expect(seen[1]).toMatchObject({ method: 'POST', body: 'a=1' });
    expect(seen[1]?.headers['content-type']).toBe('text/plain');
  });

  it('stops on endless redirects and on addresses that are not web pages', async () => {
    await expect(fetchFollowing(`${first}/loop`)).rejects.toThrow('Too many redirects');
    await expect(fetchFollowing(`${first}/file`)).rejects.toThrow('non-web');
  });
});
