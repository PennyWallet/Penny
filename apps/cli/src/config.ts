/**
 * CLI config. The public testnet values come from the repo's tracked .env.example, so IDs live in one place
 * (Constraints §3.2). The wallet, shops and relayer default to the live site; `--local` uses localhost as
 * `pnpm demo` serves it. Any single value can be overridden from the environment. The repo's .env is never read:
 * it holds the merchants' secrets, which this program has no use for.
 *
 * Roadmap: R8.02 · Design: ARCHITECTURE.md §8.3, §12
 */
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { configSchema, parseConfig, type PennyConfig } from '@penny/core';

/** The text of .env.example, put in by build.mjs: the installed program has no repo to read it from. */
declare const __PENNY_ENV_EXAMPLE__: string | undefined;

const LIVE = {
  PWA_ORIGIN: 'https://penny-wallet-app.vercel.app',
  MERCHANTS_ORIGIN: 'https://penny-shops.vercel.app',
  RELAYER_URL: 'https://penny-shops.vercel.app/relay',
  // Our seller policy, the same one the live web app uses (D47). Replace both after a testnet reset.
  SITE_BUDGET_POLICY: 'CALSMEJ52JJN3RNXN6OI2KUPGOCLSYSYS63Q7MG2R46NYCPBSI7XGPKD',
};

/** What to type to pair. Without `--local` it would pair with the live site instead of the local one. */
export const loginCommand = (local: boolean): string =>
  local ? 'stellar-pay --local login' : 'stellar-pay login';

export function loadConfig(env: NodeJS.ProcessEnv, local: boolean): PennyConfig {
  const example = parseEnv(
    typeof __PENNY_ENV_EXAMPLE__ === 'string'
      ? __PENNY_ENV_EXAMPLE__
      : readFileSync(new URL('../../../.env.example', import.meta.url), 'utf8'),
  );
  const values: Record<string, string | undefined> = { ...example, ...(local ? {} : LIVE) };
  for (const key of Object.keys(configSchema.shape)) {
    const v = env[key];
    if (v !== undefined && v !== '') values[key] = v;
  }
  return parseConfig(values);
}
