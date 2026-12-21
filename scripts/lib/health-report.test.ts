/**
 * pnpm demo's health lines: one per check with its reason and public detail; a bad body is reported.
 *
 * Roadmap: R4.10
 */
import { describe, expect, it } from 'vitest';
import { healthReport } from './health-report.js';

describe('healthReport', () => {
  it('prints one line per check, with reasons and details', () => {
    expect(
      healthReport({
        ok: false,
        network: 'stellar:testnet',
        checks: {
          rpc: { status: 'ok' },
          trustlines: {
            status: 'fail',
            reason: 'merchant_trustline_missing',
            detail: { merchants: 'ai,files' },
          },
          relayer: { status: 'skipped', reason: 'relayer_key_missing' },
        },
      }),
    ).toEqual({
      ok: false,
      lines: [
        '✓ rpc',
        '✗ trustlines: merchant_trustline_missing (merchants ai,files)',
        '– relayer: relayer_key_missing',
      ],
    });
  });

  it('reports a body it does not understand instead of throwing', () => {
    expect(healthReport('<html>')).toEqual({
      ok: false,
      lines: ['✗ /health answered in an unexpected shape'],
    });
    expect(healthReport({ ok: true, checks: { rpc: { status: 'maybe' } } }).ok).toBe(false);
  });
});
