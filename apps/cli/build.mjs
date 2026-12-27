// Builds the installable stellar-pay: dist/stellar-pay.tgz, an npm package with one file and no dependencies.
// `npm install -g <its address>` then needs only Node, not this repo.
import { execFileSync } from 'node:child_process';
import { chmodSync, cpSync, renameSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const dist = `${here}dist`;
const version = '0.1.0';

execFileSync('pnpm', ['exec', 'vite', 'build', '--config', `${here}vite.config.mjs`], {
  cwd: `${here}../web`,
  stdio: 'inherit',
});
chmodSync(`${dist}/stellar-pay.mjs`, 0o755);
cpSync(`${here}../../LICENSE`, `${dist}/LICENSE`);
cpSync(`${here}README.md`, `${dist}/README.md`);
writeFileSync(
  `${dist}/package.json`,
  JSON.stringify(
    {
      name: '@pennywallet/stellar-pay',
      version,
      description:
        'Pay x402 and MPP pages on Stellar testnet, up to a daily limit enforced on-chain.',
      license: 'MIT',
      repository: { type: 'git', url: 'git+https://github.com/PennyWallet/Penny.git' },
      type: 'module',
      bin: { 'stellar-pay': 'stellar-pay.mjs' },
      files: ['stellar-pay.mjs'],
      engines: { node: '>=22.13' },
    },
    null,
    2,
  ),
);
execFileSync('npm', ['pack', '--silent'], { cwd: dist, stdio: 'inherit' });
renameSync(`${dist}/pennywallet-stellar-pay-${version}.tgz`, `${dist}/stellar-pay.tgz`);
