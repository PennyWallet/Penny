/**
 * Waits on 127.0.0.1 for the web app to post {contractId, ruleId} after the passkey approves. Only the web
 * app's origin is answered, and the values are only a hint: `accept` checks the rule on-chain before saying yes.
 *
 * Roadmap: R8.02 · Req: L2 · Design: ARCHITECTURE.md §6.7
 */
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

const MAX_BODY = 4_096;

export interface PairingServer {
  url: string;
  close(): void;
}

export async function startPairingServer(
  pwaOrigin: string,
  accept: (callback: unknown) => Promise<boolean>,
): Promise<PairingServer> {
  const origin = new URL(pwaOrigin).origin;
  const server = createServer((req, res) => {
    const answer = (status: number, body: object) => {
      res.writeHead(status, {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'POST',
        'Access-Control-Allow-Headers': 'Content-Type',
        // Chrome asks this before a public https page may call a program on this machine.
        'Access-Control-Allow-Private-Network': 'true',
        Vary: 'Origin',
        Connection: 'close',
      });
      res.end(JSON.stringify(body));
    };
    if (req.url !== '/callback' || req.headers.origin !== origin) {
      req.resume();
      answer(403, { ok: false });
      return;
    }
    if (req.method === 'OPTIONS') return answer(200, {});
    if (req.method !== 'POST') return answer(405, { ok: false });
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (chunk: string) => {
      body += chunk;
      if (body.length > MAX_BODY) req.destroy();
    });
    req.on('end', () => {
      let json: unknown;
      try {
        json = JSON.parse(body);
      } catch {
        answer(400, { ok: false });
        return;
      }
      accept(json).then(
        (ok) => answer(ok ? 200 : 400, { ok }),
        () => answer(502, { ok: false }),
      );
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}/callback`, close: () => void server.close() };
}
