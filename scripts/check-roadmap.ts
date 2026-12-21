/**
 * Roadmap rule guard: fails if a change set touches any file but not ROADMAP.md.
 *
 * Roadmap: R1.08 · Design: Decision.md D19
 * Status: scaffold stub. Implement per ROADMAP.md, then update ROADMAP.md.
 */

import { execFileSync } from 'node:child_process';

// Usage:
//   tsx scripts/check-roadmap.ts --staged           (pre-commit hook)
//   tsx scripts/check-roadmap.ts --base origin/main (CI: compares base...HEAD)
const args = process.argv.slice(2);
const baseIdx = args.indexOf('--base');
const gitArgs = args.includes('--staged')
  ? ['diff', '--cached', '--name-only']
  : ['diff', '--name-only', `${baseIdx >= 0 ? args[baseIdx + 1] : 'origin/main'}...HEAD`];

const changed = execFileSync('git', gitArgs, { encoding: 'utf8' })
  .split('\n')
  .map((line) => line.trim())
  .filter((line) => line.length > 0);

if (changed.length > 0 && !changed.includes('ROADMAP.md')) {
  process.stderr.write(
    'ROADMAP.md was not updated. Every contribution must update ROADMAP.md ' +
      '(status, evidence, new tasks, counts, update-log line). See AGENTS.md.\n',
  );
  process.exit(1);
}
