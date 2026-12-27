/**
 * `pnpm demo`: one command for the whole demo.
 * 1. Needs a `.env` from `pnpm run setup` (or `--env <file>`); never prints it.
 * 2. Starts the merchants server and waits for it.
 * 3. Health check: prints every external dependency and names any that is down (M7). The demo keeps
 *    going either way, so a flaky shared service doesn't block everything else.
 * 4. Builds the extension (a failure is a warning: it doesn't stop the web demo).
 * 5. Starts the PWA, prints the URLs, and stops everything on Ctrl+C.
 *
 * Usage: pnpm demo [--env <file>] [--no-extension]
 * Roadmap: R4.10 · Req: M7 · Design: ARCHITECTURE.md §13
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, parseEnv } from 'node:util';
import { healthReport } from './lib/health-report.js';

const HUB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const children: ChildProcess[] = [];

function stopAll(code: number): never {
  for (const child of children) if (child.exitCode === null) child.kill('SIGTERM');
  process.exit(code);
}

function run(args: string[], env: NodeJS.ProcessEnv, label: string): ChildProcess {
  const child = spawn('pnpm', args, { cwd: HUB, env, stdio: ['ignore', 'pipe', 'pipe'] });
  const prefix = (chunk: Buffer) =>
    chunk
      .toString()
      .split('\n')
      .filter((l) => l.trim() !== '')
      .map((l) => `  [${label}] ${l}`)
      .join('\n');
  child.stdout?.on('data', (c: Buffer) => console.log(prefix(c)));
  child.stderr?.on('data', (c: Buffer) => console.error(prefix(c)));
  children.push(child);
  return child;
}

function finished(child: ChildProcess): Promise<number> {
  return new Promise((done) => child.on('exit', (code) => done(code ?? 1)));
}

async function waitFor(url: string, timeoutMs: number): Promise<boolean> {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    try {
      if ((await fetch(url)).ok) return true;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

async function main(): Promise<void> {
  const { values: args } = parseArgs({
    options: { env: { type: 'string' }, 'no-extension': { type: 'boolean', default: false } },
  });
  const envPath = resolve(args.env ?? join(HUB, '.env'));
  if (!existsSync(envPath)) {
    console.error(`✗ No ${envPath}. Run \`pnpm run setup\` first (it works on an empty testnet).`);
    process.exit(1);
  }
  // Passed to the children only; never printed.
  const env = { ...process.env, ...parseEnv(readFileSync(envPath, 'utf8')) };
  if (env['NETWORK'] !== 'stellar:testnet') {
    console.error('✗ NETWORK must be stellar:testnet. Penny never touches mainnet.');
    process.exit(1);
  }
  const port = env['PORT'] ?? '8787';
  const merchantsUrl = `http://localhost:${port}`;
  const pwaUrl = env['PWA_ORIGIN'] ?? 'http://localhost:5173';
  process.on('SIGINT', () => stopAll(0));
  process.on('SIGTERM', () => stopAll(0));

  console.log('▸ Starting merchants');
  const merchants = run(['--filter', '@penny/merchants', 'start'], env, 'merchants');
  merchants.on('exit', (code) => {
    console.error(`✗ merchants exited (${code ?? 'signal'})`);
    stopAll(1);
  });
  if (!(await waitFor(`${merchantsUrl}/ping`, 30_000))) {
    console.error(`✗ merchants did not answer on ${merchantsUrl}/ping`);
    stopAll(1);
  }

  console.log('\n▸ Health check');
  try {
    const report = healthReport(await (await fetch(`${merchantsUrl}/health`)).json());
    for (const line of report.lines) console.log(`  ${line}`);
    if (!report.ok)
      console.log('  Some services are down: the demo still starts, but those flows will fail.');
  } catch {
    console.log('  ✗ /health did not answer');
  }

  let extension = 'skipped (--no-extension)';
  if (!args['no-extension']) {
    console.log('\n▸ Building the extension');
    const code = await finished(run(['--filter', '@penny/extension', 'build'], env, 'extension'));
    extension =
      code === 0
        ? join(HUB, 'apps/extension/.output/chrome-mv3') + ' (load unpacked in chrome://extensions)'
        : `build failed (exit ${code}); the web demo still runs`;
  }

  console.log('\n▸ Starting the web app');
  run(['--filter', '@penny/web', 'dev'], env, 'web');
  const webUp = await waitFor(pwaUrl, 60_000);

  // The terminal never reads .env, so approved sellers need this one public value from the shell.
  const policy = env['SITE_BUDGET_POLICY'] ?? '';
  const policyHint =
    policy === ''
      ? ''
      : `\n  Terminal    for \`login --seller\`, first run: export SITE_BUDGET_POLICY=${policy}`;

  console.log(`
✓ Penny demo (Stellar testnet only)
  Merchants   ${merchantsUrl}
  Web app     ${pwaUrl}${webUp ? '' : '  (not answering yet; see the [web] lines above)'}
  Extension   ${extension}
  Health      ${merchantsUrl}/health${policyHint}
Press Ctrl+C to stop.`);
}

main().catch(() => stopAll(1));
