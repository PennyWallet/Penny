/**
 * Setup only ever uploads the exact contract we tested.
 *
 * Roadmap: R8.01
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { localBuild } from './site-budget-contract.js';

describe('localBuild', () => {
  it('refuses a missing file, and a build that is not this contract', () => {
    const path = join(mkdtempSync(join(tmpdir(), 'penny-wasm-')), 'site_budget.wasm');
    expect(localBuild(path)).toBeUndefined();
    writeFileSync(path, 'something else');
    expect(localBuild(path)).toBeUndefined();
  });
});
