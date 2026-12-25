/**
 * Runs before `pnpm install`: fetches the component repos when Penny was cloned without
 * `--recurse-submodules`. Without them pnpm stops at a missing workspace package, which says nothing about
 * the cause. Plain JavaScript with no dependencies, because nothing is installed yet.
 *
 * Roadmap: R9.35
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const parts = ['packages/core', 'apps/web', 'apps/extension', 'apps/merchants'];
const missing = () => parts.filter((dir) => !existsSync(`${root}/${dir}/package.json`));

if (missing().length > 0) {
  console.error(
    'Penny is split over five repos and this copy has only the first. Fetching the rest…',
  );
  if (existsSync(`${root}/.git`))
    spawnSync('git', ['submodule', 'update', '--init', '--recursive'], {
      cwd: root,
      stdio: 'inherit',
    });
  const left = missing();
  if (left.length > 0) {
    console.error(
      [
        `Still missing: ${left.join(', ')}.`,
        'Clone Penny with git (a ZIP download leaves these out):',
        '  git clone --recurse-submodules https://github.com/PennyWallet/Penny.git',
      ].join('\n'),
    );
  } else {
    // pnpm listed the workspace before this ran, so this install can't see the new folders.
    console.error('Fetched. Now run `pnpm install` once more.');
  }
  process.exit(1);
}
