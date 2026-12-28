/**
 * Keeps this terminal's key in the Mac's keychain, which macOS encrypts, instead of in a file. It runs Apple's own
 * `security` program, so it needs no new dependency.
 *
 * It protects copies: backups, a synced folder, a file sent to the wrong place. A program running as you can still
 * ask the keychain for the key, as it could read the file, and the on-chain limit is what holds then.
 *
 * Roadmap: R9.85 · Design: ARCHITECTURE.md §8.3, Decision.md T32
 */
import { spawn } from 'node:child_process';
import { PennyError, type SecretVault } from '@penny/core';

const SERVICE = 'Penny stellar-pay';
/** What `security` answers when there is no such item. */
const NOT_FOUND = 44;
/** A locked keychain opens a password window, and a script has nobody there to answer it. */
const WAIT_MS = 60_000;

export type Security = (args: string[], stdin?: string) => Promise<{ code: number; out: string }>;

const runSecurity: Security = (args, stdin = '') =>
  new Promise((done) => {
    const child = spawn('/usr/bin/security', args, {
      stdio: ['pipe', 'pipe', 'ignore'],
      timeout: WAIT_MS,
    });
    let out = '';
    child.stdout.setEncoding('utf8').on('data', (text: string) => (out += text));
    child.stdin.on('error', () => undefined);
    child.stdin.end(stdin);
    child.on('error', () => done({ code: -1, out: '' }));
    child.on('close', (code) => done({ code: code ?? -1, out }));
  });

const problem = (what: string) =>
  new PennyError(
    'SIGNING_FAILED',
    `Couldn't ${what} this terminal's key in your Mac's keychain. If the keychain is locked, run "security unlock-keychain", then try again`,
  );

export function macKeychain(security: Security = runSecurity): SecretVault {
  const item = (id: string) => ['-s', SERVICE, '-a', id];
  const get = async (id: string): Promise<string | undefined> => {
    const { code, out } = await security(['find-generic-password', ...item(id), '-w']);
    if (code === NOT_FOUND) return undefined;
    if (code !== 0) throw problem('read');
    return out.trim();
  };
  return {
    get,
    async set(id, secret) {
      // Both end up in a command line for `security`, where a quote or a line break would mean something else.
      if (![id, secret].every((s) => /^[\w-]+$/.test(s))) throw problem('save');
      // Sent on stdin: anyone using this Mac can see the arguments of a running program.
      const add = `add-generic-password -U -s "${SERVICE}" -a ${id} -l "Penny: key of a paired terminal" -w ${secret}\n`;
      await security(['-i'], add);
      // `security -i` answers 0 even when the command failed, so only reading the key back shows it was saved.
      if ((await get(id)) !== secret) throw problem('save');
    },
    /** A leftover item is encrypted and its device is gone, so a keychain that won't open is no reason to stop. */
    async remove(id) {
      await security(['delete-generic-password', ...item(id)]);
    },
  };
}
