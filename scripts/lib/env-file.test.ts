/**
 * Setup's env handling: parse, render in the template's layout, and merge on reruns.
 *
 * Roadmap: R4.01
 */
import { describe, expect, it } from 'vitest';
import { mergeEnv, parseEnv, renderEnv } from './env-file.js';

const TEMPLATE = `# Network
NETWORK=stellar:testnet
RPC_URL=https://soroban-testnet.stellar.org

# Secrets
RELAYER_API_KEY=
FAUCET_SECRET=
`;

describe('env file', () => {
  it('parses keys and ignores comments and blank lines', () => {
    expect(parseEnv(TEMPLATE)).toEqual({
      NETWORK: 'stellar:testnet',
      RPC_URL: 'https://soroban-testnet.stellar.org',
      RELAYER_API_KEY: '',
      FAUCET_SECRET: '',
    });
    expect(parseEnv('lower=x\n  KEY = y\nA_1=b=c')).toEqual({ A_1: 'b=c' });
  });

  it('renders in the template layout and appends unknown keys', () => {
    const out = renderEnv(TEMPLATE, {
      NETWORK: 'stellar:testnet',
      FAUCET_SECRET: 'S1',
      EXTRA: 'x',
    });
    expect(out).toBe(`# Network
NETWORK=stellar:testnet
RPC_URL=

# Secrets
RELAYER_API_KEY=
FAUCET_SECRET=S1

# --- Added by setup ---
EXTRA=x
`);
  });

  it('keeps existing keys and hand-entered values on a rerun', () => {
    const merged = mergeEnv({
      template: parseEnv(TEMPLATE),
      existing: { FAUCET_SECRET: 'S-old', RELAYER_API_KEY: 'pasted' },
      generated: { FAUCET_SECRET: 'S-new' },
      secretKeys: ['FAUCET_SECRET'],
      fresh: false,
    });
    expect(merged).toMatchObject({
      FAUCET_SECRET: 'S-old',
      RELAYER_API_KEY: 'pasted',
      NETWORK: 'stellar:testnet',
    });
  });

  it('fresh replaces generated secrets but keeps hand-entered values', () => {
    const merged = mergeEnv({
      template: parseEnv(TEMPLATE),
      existing: { FAUCET_SECRET: 'S-old', RELAYER_API_KEY: 'pasted' },
      generated: { FAUCET_SECRET: 'S-new' },
      secretKeys: ['FAUCET_SECRET'],
      fresh: true,
    });
    expect(merged).toMatchObject({ FAUCET_SECRET: 'S-new', RELAYER_API_KEY: 'pasted' });
  });

  it('never lets an existing empty value hide a template default', () => {
    const merged = mergeEnv({
      template: parseEnv(TEMPLATE),
      existing: { RPC_URL: '' },
      generated: {},
      secretKeys: [],
      fresh: false,
    });
    expect(merged['RPC_URL']).toBe('https://soroban-testnet.stellar.org');
  });
});
