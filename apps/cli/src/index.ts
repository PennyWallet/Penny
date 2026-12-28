/**
 * stellar-pay: pays x402 and MPP pages from a terminal or a script, under a daily limit the chain enforces.
 * stdout carries only the bought content or the asked-for data; everything said to the user goes to stderr.
 * Exit codes: 0 done · 1 error · 2 wrong usage · 3 refused, nothing paid · 4 paid, but the content didn't arrive
 * (or the result isn't known yet).
 *
 * Roadmap: R8.02, R9.60 · Req: S6, S8 · Design: ARCHITECTURE.md §8.3
 */
import { randomBytes } from 'node:crypto';
import { hostname } from 'node:os';
import { createInterface } from 'node:readline/promises';
import {
  activeDevice,
  createPenny,
  DEFAULTS,
  formatUsdc,
  MAX_SELLERS,
  parseUsdc,
  PennyError,
  rpcChainIo,
  sellerShare,
  type ApprovedSeller,
  type DeviceKey,
  type PennyErrorCode,
  type WalletRecord,
} from '@penny/core';
import { Command, InvalidArgumentError } from 'commander';
import qrcode from 'qrcode-terminal';
import { createApprover } from './approver.js';
import { refusedByChain } from './chain-refusal.js';
import { loadConfig, loginCommand } from './config.js';
import { configDir, createFileStorage } from './file-store.js';
import { macKeychain } from './keychain.js';
import { createLogin } from './login.js';
import { lineBreakAfter } from './line-break.js';
import { onChainLimits } from './on-chain-limits.js';
import { ruleProblem, walletProblem } from './pasted.js';
import { startPairingServer } from './pairing-server.js';
import { nodePlatform } from './platform.js';
import { refusalHint } from './refusal-hint.js';
import { rootCause, rpcDown, unreachable } from './unreachable.js';
import { shopOrigin, withoutShop, withShop } from './shops.js';

const say = (line: string) => void process.stderr.write(`${line}\n`);
const out = (line: string) => void process.stdout.write(`${line}\n`);
const explorer = (tx: string) => `https://stellar.expert/explorer/testnet/tx/${tx}`;
const interactive = () => process.stdin.isTTY === true && process.stderr.isTTY === true;

async function question(text: string, signal?: AbortSignal): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  try {
    return (
      await (signal === undefined ? rl.question(text) : rl.question(text, { signal }))
    ).trim();
  } finally {
    rl.close();
  }
}

const REFUSED: ReadonlySet<PennyErrorCode> = new Set<PennyErrorCode>([
  'INSUFFICIENT_FUNDS',
  'OVER_CAP',
  'SITE_BUDGET_EXCEEDED',
  'SITE_MUTED',
  'USER_REJECTED',
  'WRONG_NETWORK',
  'UNSUPPORTED_ASSET',
  'UNSUPPORTED_PROTOCOL',
  'NO_COMPATIBLE_OPTION',
  'DEVICE_REVOKED',
  'EXPIRED',
]);

const usdc = (text: string) => {
  try {
    return parseUsdc(text);
  } catch {
    throw new InvalidArgumentError('Use a USDC amount like 0.10.');
  }
};
const collect = (value: string, all: string[]) => [...all, value];

const program = new Command('stellar-pay')
  .description('Pay x402 and MPP pages on Stellar testnet, up to a daily limit enforced on-chain.')
  .option('--local', 'use the wallet and shops started by `pnpm demo` instead of the live site')
  .exitOverride((e) => process.exit(e.exitCode === 0 ? 0 : 2))
  .showHelpAfterError('Run stellar-pay --help to see how.');

const isLocal = () => program.opts<{ local?: boolean }>().local === true;

function app() {
  const config = loadConfig(process.env, isLocal());
  const storage = createFileStorage(configDir(process.env), {
    secret: process.env['PENNY_DEVICE_SECRET'] || undefined,
    keychain: process.platform === 'darwin' ? macKeychain() : undefined,
    newKeysInFile: process.env['PENNY_KEYCHAIN'] === 'off',
  });
  const platform = nodePlatform(storage);
  const chain = rpcChainIo(config, {
    walletContractId: async () => (await platform.store.wallet.get())?.contractId,
  });
  return { config, storage, platform, penny: createPenny(platform, config, chain) };
}

async function paired(
  platform: ReturnType<typeof app>['platform'],
): Promise<{ wallet: WalletRecord; device: DeviceKey }> {
  const wallet = await platform.store.wallet.get();
  const device = await activeDevice(platform.store, 'cli');
  if (wallet === undefined || device === undefined)
    throw new PennyError(
      'DEVICE_REVOKED',
      `This terminal is not paired. Run: ${loginCommand(isLocal())}`,
    );
  return { wallet, device };
}

/** Who this terminal may pay, and how much each may take a day. */
const saySellers = (lead: string, sellers: readonly ApprovedSeller[], dailyLimit: bigint) => {
  const one = sellers.length === 1;
  const most = `up to ${formatUsdc(sellerShare(dailyLimit, sellers.length))} USDC a day`;
  say(`${lead} only ${one ? 'this seller' : 'these sellers'}, ${most}${one ? '' : ' each'}:`);
  for (const s of sellers) say(`  ${s.address}  ${s.name}`);
};

/** Who each page asks to be paid. Two pages of one seller count once. */
async function sellersOf(
  penny: ReturnType<typeof app>['penny'],
  urls: string[],
): Promise<ApprovedSeller[]> {
  for (const url of urls)
    if (!URL.canParse(url) || !/^https?:$/.test(new URL(url).protocol))
      return program.error(`error: not a web address: ${url}`);
  const found = await Promise.all(urls.map((url) => penny.sellerAt(url)));
  const unique = [...new Map(found.map((s) => [s.address, s])).values()];
  if (unique.length > MAX_SELLERS)
    return program.error(`error: at most ${MAX_SELLERS} sellers for one terminal`);
  return unique;
}

interface LoginOptions {
  print?: boolean;
  wallet?: string;
  rule?: string;
  name: string;
  seller: string[];
}

program
  .command('login')
  .description('pair this terminal with your Penny wallet (up to 1 USDC a day)')
  .option('--print', 'print the link and a QR code instead of opening a browser here')
  .option('--wallet <address>', 'finish a printed pairing: the wallet the web app showed')
  .option('--rule <number>', 'finish a printed pairing: the rule the web app showed')
  .option('--name <name>', 'how this device appears in your wallet', `Terminal on ${hostname()}`)
  .option(
    '--seller <url>',
    'only let this terminal pay the seller of this paid page, enforced on-chain (repeat for more)',
    collect,
    [],
  )
  .action(async (o: LoginOptions) => {
    const a = app();
    const login = createLogin({ ...a, newId: () => randomBytes(3).toString('hex') });
    const done = async (d: DeviceKey) => {
      if (d.sellers === undefined) {
        say(`Paired. This terminal can pay up to ${formatUsdc(d.capPerPeriod)} USDC a day.`);
        say('To let it pay only sellers you choose, pair again with --seller <url>.');
      } else saySellers('Paired. The chain lets it pay', d.sellers, d.capPerPeriod);
      const place = await a.storage.keyPlace(d.id);
      if (place === 'keychain') say("Its key is in your Mac's keychain.");
      if (place === 'file')
        say(`Its key is in ${configDir(process.env)}, readable only by you but not encrypted.`);
      say('Remove it any time under Devices in the web app.');
    };
    const pasted = (wallet: string, rule: string) => ({
      contractId: wallet.trim(),
      ruleId: Number(rule),
    });
    /** Asks until the answer could be right, so a wrong paste is explained at once. */
    const ask = async (
      text: string,
      problem: (answer: string) => string | undefined,
      signal?: AbortSignal,
    ): Promise<string> => {
      for (;;) {
        const answer = await question(text, signal);
        const why = problem(answer);
        if (why === undefined) return answer;
        say(why);
      }
    };
    if (o.wallet !== undefined || o.rule !== undefined) {
      if (o.seller.length > 0)
        return program.error('error: --seller belongs to the login that starts the pairing');
      const why = walletProblem(o.wallet ?? '') ?? ruleProblem(o.rule ?? '');
      if (why !== undefined) throw new PennyError('INVALID_REQUEST', why);
      const answer = pasted(o.wallet ?? '', o.rule ?? '');
      return done(await a.storage.withLock(() => login.finish(answer)));
    }

    // Before the user goes anywhere: a wallet can't add this terminal with a list if there is no policy for it.
    if (o.seller.length > 0 && a.config.siteBudgetPolicy === undefined)
      throw new PennyError(
        'INVALID_REQUEST',
        'Approved sellers need SITE_BUDGET_POLICY: `pnpm demo` prints the line to run first.',
      );
    const sellers = o.seller.length === 0 ? undefined : await sellersOf(a.penny, o.seller);
    if (sellers !== undefined)
      saySellers('This terminal asks to pay', sellers, DEFAULTS.cliCapPerDay);
    const pending = await a.storage.withLock(() => login.start(o.name.slice(0, 64), sellers));
    const code = await a.penny.pairing.code(pending.publicKey);
    const finish = (answer: unknown) => a.storage.withLock(() => login.finish(answer));
    const steps = (url: string) => {
      say(`Code: ${code}`);
      say('Check that the web app shows the same code, then approve with your passkey.');
      say('');
      say(url);
    };

    if (o.print === true) {
      const url = login.link(pending);
      steps(url);
      qrcode.generate(url, { small: true }, say);
      if (!interactive()) {
        say(`Then run: ${loginCommand(isLocal())} --wallet <address> --rule <number>`);
        return;
      }
      const wallet = await ask('Wallet shown by the web app (starts with C): ', walletProblem);
      return done(await finish(pasted(wallet, await ask('Rule: ', ruleProblem))));
    }

    let resolve!: (d: DeviceKey) => void;
    const arrived = new Promise<DeviceKey>((r) => (resolve = r));
    const server = await startPairingServer(a.config.pwaOrigin, async (answer) => {
      try {
        resolve(await finish(answer));
        return true;
      } catch (e) {
        if (e instanceof PennyError && e.code === 'INVALID_REQUEST') {
          say(e.message);
          return false;
        }
        const down = rpcDown(e, a.config.rpcUrl);
        if (down !== undefined) say(down);
        throw e;
      }
    });
    const stop = new AbortController();
    try {
      const url = login.link(pending, server.url);
      steps(url);
      a.platform.openUrl(url);
      say('');
      say('Waiting for your approval…');
      // Some browsers block a web page from calling this machine; the web app then shows the values instead.
      const typed = async (): Promise<DeviceKey> => {
        for (;;) {
          const wallet = await ask(
            'If the web app shows a wallet and rule, paste the wallet here (starts with C): ',
            walletProblem,
            stop.signal,
          );
          const rule = await ask('Rule: ', ruleProblem, stop.signal);
          try {
            return await finish(pasted(wallet, rule));
          } catch (e) {
            say(rpcDown(e, a.config.rpcUrl) ?? (e instanceof Error ? e.message : String(e)));
          }
        }
      };
      const manual = interactive()
        ? typed().catch(() => new Promise<never>(() => undefined))
        : new Promise<never>(() => undefined);
      const device = await Promise.race([arrived, manual]);
      say('');
      await done(device);
    } finally {
      stop.abort();
      server.close();
    }
  });

program
  .command('pay')
  .description('fetch a URL, paying if it asks; the content goes to stdout')
  .argument('<url>')
  .option('--max <usdc>', 'refuse a price above this', usdc)
  .option('--yes', "don't ask, for prices up to --max (0.10 if not given)")
  .option('-X, --request <method>', 'HTTP method (GET, or POST with --data)')
  .option('-d, --data <body>', 'request body')
  .option('-H, --header <line>', 'request header, like "Accept: application/json"', collect, [])
  .action(
    async (
      url: string,
      o: { max?: bigint; yes?: boolean; request?: string; data?: string; header: string[] },
    ) => {
      if (!URL.canParse(url) || !/^https?:$/.test(new URL(url).protocol))
        return program.error(`error: not a web address: ${url}`);
      const headers = new Headers();
      for (const line of o.header) {
        const at = line.indexOf(':');
        if (at < 1) return program.error(`error: a header looks like "Name: value"`);
        headers.append(line.slice(0, at).trim(), line.slice(at + 1).trim());
      }
      const a = app();
      const { device } = await paired(a.platform);
      await a.storage.withLock(async () => {
        await a.penny.receipts.reconcile();
        const before = new Set((await a.platform.store.receipts.list()).map((r) => r.id));
        const newest = async () =>
          (await a.platform.store.receipts.list()).find((r) => !before.has(r.id));
        const init: RequestInit = {
          method: o.request ?? (o.data === undefined ? 'GET' : 'POST'),
          headers,
          ...(o.data === undefined ? {} : { body: o.data }),
        };
        const approver = createApprover({
          yes: o.yes === true,
          max: o.max,
          shops: await a.storage.shops.get(),
          sellers: device.sellers,
          confirm: interactive() ? async (q) => /^y(es)?$/i.test(await question(q)) : undefined,
        });
        let res: Response;
        try {
          res = await a.penny.fetch(url, init, { approver, surface: 'cli' });
        } catch (e) {
          const r = await newest();
          if (r?.status === 'unknown') {
            const what =
              e instanceof PennyError && e.code !== 'NETWORK_ERROR'
                ? `${r.displayDomain} says the payment of ${formatUsdc(r.amount)} USDC didn't go through, but it could still take it for up to 2 minutes`
                : `No answer after sending ${formatUsdc(r.amount)} USDC. It may still go through`;
            say(`${what}: check "stellar-pay history" before paying again.`);
            const why = refusalHint(e, url, isLocal());
            if (why !== undefined) say(why);
            process.exitCode = 4;
            return;
          }
          throw e;
        }
        const content = new Uint8Array(await res.arrayBuffer());
        process.stdout.write(content);
        process.stdout.write(lineBreakAfter(content, process.stdout.isTTY));
        const r = await newest();
        if (r !== undefined) {
          const amount = `${formatUsdc(r.amount)} USDC`;
          const tx = r.txHash === undefined ? '' : ` · ${explorer(r.txHash)}`;
          if (r.status !== 'settled') {
            say(
              r.status === 'paid_not_delivered'
                ? `Paid ${amount}, but ${r.displayDomain} did not deliver (it answered ${res.status})${tx}`
                : `Sent ${amount}, but ${r.displayDomain} answered ${res.status} without confirming it. Check "stellar-pay history" before paying again.`,
            );
            process.exitCode = 4;
            return;
          }
          say(`Paid ${amount} to ${r.displayDomain}${tx}`);
          const usage = await a.penny.wallet.capUsage(device, r.payTo).catch(() => undefined);
          const whom = (device.sellers?.length ?? 1) > 1 ? ` for ${r.displayDomain}` : '';
          if (usage !== undefined) say(`${formatUsdc(usage.remaining)} USDC left today${whom}`);
        }
        if (!res.ok) {
          say(`The site answered ${res.status}.`);
          process.exitCode = 1;
        }
      });
    },
  );

program
  .command('balance')
  .description('USDC in the wallet')
  .option('--json', 'print JSON')
  .action(async (o: { json?: boolean }) => {
    const a = app();
    const { wallet } = await paired(a.platform);
    const amount = formatUsdc(await a.penny.wallet.balance(wallet.contractId));
    out(
      o.json === true
        ? JSON.stringify({ wallet: wallet.contractId, usdc: amount })
        : `${amount} USDC in ${wallet.contractId}`,
    );
  });

program
  .command('limits')
  .description("this terminal's daily limit and what is left of it")
  .option('--json', 'print JSON')
  .option(
    '--on-chain',
    "read every device's limit from the wallet's contract, and say what isn't on-chain",
  )
  .option('--wallet <address>', 'with --on-chain: any Penny wallet, even one not paired here')
  .action(async (o: { json?: boolean; onChain?: boolean; wallet?: string }) => {
    const a = app();
    if (o.wallet !== undefined && o.onChain !== true)
      return program.error('error: --wallet needs --on-chain');
    if (o.onChain === true) {
      if (o.json === true) return program.error('error: --on-chain has no JSON output');
      const why = o.wallet === undefined ? undefined : walletProblem(o.wallet);
      if (why !== undefined) throw new PennyError('INVALID_REQUEST', why);
      const id = o.wallet?.trim() ?? (await paired(a.platform)).wallet.contractId;
      const io = rpcChainIo(a.config, { walletContractId: () => Promise.resolve(id) });
      for (const line of await onChainLimits(io, id, a.config)) out(line);
      return;
    }
    const { device } = await paired(a.platform);
    const u = await a.penny.wallet.capUsage(device);
    const cap = formatUsdc(device.capPerPeriod);
    const [spent, left] = [formatUsdc(u.spent), formatUsdc(u.remaining)];
    const each = await Promise.all(
      (device.sellers ?? []).map(async (s) => {
        const own = await a.penny.wallet.capUsage(device, s.address);
        const [used, rest] = [own.spent, own.remaining];
        return {
          ...s,
          perDay: formatUsdc(used + rest),
          spent: formatUsdc(used),
          remaining: formatUsdc(rest),
        };
      }),
    );
    if (o.json === true)
      return out(
        JSON.stringify({
          perDay: cap,
          spent,
          remaining: left,
          onChain: true,
          sellers: device.sellers === undefined ? null : each,
          estimated: u.estimated,
        }),
      );
    out(`${left} USDC left of ${cap} a day (${spent} spent in the last 24 hours)`);
    if (each.length > 0) {
      out('Only these sellers, enforced on-chain:');
      for (const s of each)
        out(`  ${s.address}  ${s.name}  ${s.remaining} USDC left of ${s.perDay}`);
    }
    if (u.estimated) out('Estimated from this terminal, because the chain could not be read.');
  });

program
  .command('history')
  .description('payments made from this terminal')
  .option('--json', 'print JSON')
  .action(async (o: { json?: boolean }) => {
    const a = app();
    await a.storage.withLock(async () => {
      await a.penny.receipts.reconcile();
      await a.penny.receipts.recheck();
    });
    const rows = (await a.penny.receipts.list({ limit: 50 })).map((r) => ({
      at: new Date(r.createdAt).toISOString(),
      status: r.status,
      usdc: formatUsdc(r.amount),
      url: `${r.origin}${r.resourcePath}`,
      ...(r.txHash === undefined ? {} : { tx: r.txHash }),
    }));
    if (o.json === true) return out(JSON.stringify(rows));
    if (rows.length === 0) return say('No payments yet.');
    for (const r of rows)
      out([r.at, r.status, `${r.usdc} USDC`, r.url, r.tx ?? ''].join('  ').trimEnd());
  });

/** Letting this terminal pay more sites takes a person, so a script or an agent can't do it by running a command. */
async function confirmed(text: string): Promise<boolean> {
  if (!interactive())
    throw new PennyError(
      'USER_REJECTED',
      'Only a person at a terminal can do this. Nothing was changed.',
    );
  const yes = /^y(es)?$/i.test(await question(`${text} [y/N] `));
  if (!yes) {
    say('Nothing was changed.');
    process.exitCode = 3;
  }
  return yes;
}

const shops = program
  .command('shops')
  .description('the shops this terminal may pay; until you add one, it may pay any site');

shops
  .command('list', { isDefault: true })
  .description('show the approved shops')
  .option('--json', 'print JSON')
  .action(async (o: { json?: boolean }) => {
    const list = await app().storage.shops.get();
    if (o.json === true)
      return out(JSON.stringify({ onlyApproved: list !== undefined, shops: list ?? [] }));
    if (list === undefined) return say('No list: this terminal may pay any site.');
    if (list.length === 0) return say('The list is empty: this terminal may not pay any site.');
    for (const shop of list) out(shop);
  });

shops
  .command('add')
  .description('approve a shop; from the first one on, only approved shops are paid')
  .argument('<address>', "any address on the shop's site")
  .action(async (address: string) => {
    const { storage } = app();
    const shop = shopOrigin(address);
    if ((await storage.shops.get())?.includes(shop) === true)
      return say(`${shop} is already approved.`);
    if (!(await confirmed(`Let this terminal pay ${shop}?`))) return;
    await storage.withLock(async () =>
      storage.shops.set(withShop(await storage.shops.get(), shop)),
    );
    say(`Approved ${shop}. This terminal pays only the shops in "stellar-pay shops".`);
  });

shops
  .command('remove')
  .description('stop paying a shop')
  .argument('<address>', "any address on the shop's site")
  .action(async (address: string) => {
    const { storage } = app();
    const shop = shopOrigin(address);
    await storage.withLock(async () => {
      const list = await storage.shops.get();
      if (list?.includes(shop) !== true) {
        say(`${shop} is not in the list.`);
        process.exitCode = 1;
        return;
      }
      const left = withoutShop(list, shop);
      await storage.shops.set(left);
      say(`Removed ${shop}.`);
      if (left?.length === 0) say('The list is empty, so this terminal may not pay any site now.');
    });
  });

shops
  .command('off')
  .description('delete the list, so this terminal may pay any site again')
  .action(async () => {
    const { storage } = app();
    if ((await storage.shops.get()) === undefined) return say('There is no list.');
    if (!(await confirmed('Delete the list and let this terminal pay any site?'))) return;
    await storage.withLock(() => storage.shops.set(undefined));
    say('This terminal may pay any site again, up to its limits.');
  });

try {
  await program.parseAsync();
} catch (e) {
  process.exitCode = explain(e);
}

/** Says what went wrong and answers the exit code. */
function explain(e: unknown): number {
  if (!(e instanceof PennyError)) {
    if (!unreachable(e)) throw e;
    say('Could not connect. Check your internet connection, then try again.');
    return 1;
  }
  if (e.code === 'DEVICE_REVOKED' && !e.message.includes('login')) {
    say(`This terminal was removed from the wallet. Pair it again: ${loginCommand(isLocal())}`);
    return 3;
  }
  // While signing, nothing has been sent yet, so nothing can have been paid.
  if (e.code === 'SIGNING_FAILED' && e.cause !== undefined) {
    if (refusedByChain(e)) {
      say(
        "The chain refused this payment: it breaks this terminal's daily limit or seller list. Nothing was paid.",
      );
      return 3;
    }
    say(
      unreachable(e)
        ? 'The connection to Stellar testnet dropped before the payment was signed. Nothing was paid. Try again.'
        : `${e.message}: ${rootCause(e)}. Nothing was paid.`,
    );
    return 1;
  }
  say(rpcDown(e, loadConfig(process.env, isLocal()).rpcUrl) ?? e.message);
  return REFUSED.has(e.code) ? 3 : 1;
}
