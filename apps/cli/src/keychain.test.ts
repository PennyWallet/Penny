/** The keychain adapter against a stand-in for Apple's `security`, whose answers were recorded on macOS 27.3. */
import { describe, expect, it } from 'vitest';
import { macKeychain, type Security } from './keychain.js';

const KEY = `S${'A'.repeat(55)}`;

function fakeSecurity(opts: { full?: boolean; locked?: boolean } = {}) {
  const items = new Map<string, string>();
  const calls: string[][] = [];
  const run: Security = (args, stdin = '') => {
    calls.push(args);
    if (args[0] === '-i') {
      const m = /^add-generic-password -U -s "Penny stellar-pay" -a (\S+) .* -w (\S+)\n$/.exec(
        stdin,
      );
      if (m?.[1] !== undefined && m[2] !== undefined && opts.full !== true) items.set(m[1], m[2]);
      return Promise.resolve({ code: 0, out: '' });
    }
    if (opts.locked === true) return Promise.resolve({ code: 128, out: '' });
    const id = args[args.indexOf('-a') + 1] ?? '';
    const found = items.get(id);
    if (found === undefined) return Promise.resolve({ code: 44, out: '' });
    if (args[0] === 'delete-generic-password') items.delete(id);
    return Promise.resolve({ code: 0, out: `${found}\n` });
  };
  return { run, calls, items };
}

describe('macKeychain', () => {
  it('saves, reads and removes a key', async () => {
    const vault = macKeychain(fakeSecurity().run);
    expect(await vault.get('cli-1')).toBeUndefined();
    await vault.set('cli-1', KEY);
    expect(await vault.get('cli-1')).toBe(KEY);
    await vault.remove('cli-1');
    await vault.remove('cli-1');
    expect(await vault.get('cli-1')).toBeUndefined();
  });

  it('never puts the key where a list of running programs would show it', async () => {
    const { run, calls } = fakeSecurity();
    await macKeychain(run).set('cli-1', KEY);
    expect(calls.flat().join(' ')).not.toContain(KEY);
  });

  it('notices a key that was not saved, although `security` reports success', async () => {
    await expect(macKeychain(fakeSecurity({ full: true }).run).set('cli-1', KEY)).rejects.toThrow(
      /Couldn't save .*security unlock-keychain/,
    );
  });

  it('says what to do when the keychain is locked, instead of "no key"', async () => {
    await expect(macKeychain(fakeSecurity({ locked: true }).run).get('cli-1')).rejects.toThrow(
      /Couldn't read .*security unlock-keychain/,
    );
  });

  it('runs nothing for an ID that could carry another command', async () => {
    const { run, calls } = fakeSecurity();
    for (const id of ['x -w y', 'x\ndelete-keychain', 'x"'])
      await expect(macKeychain(run).set(id, KEY)).rejects.toThrow(/Couldn't save/);
    expect(calls).toEqual([]);
  });
});
