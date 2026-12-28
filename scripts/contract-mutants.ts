/**
 * Tests the tests of contracts/site-budget. It breaks a copy of the contract in one small way at a time (a check
 * removed, a comparison one off, a change not saved) and expects a test to fail each time. A break that no test
 * notices is a gap in the tests. Needs Rust, no network; takes about three minutes.
 *
 * Usage: pnpm --filter @penny/scripts exec tsx contract-mutants.ts
 *
 * Roadmap: R9.87 · Req: L8
 */
import { spawn } from 'node:child_process';
import {
  appendFileSync,
  constants,
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CONTRACT = join(dirname(fileURLToPath(import.meta.url)), '../contracts/site-budget');
const WORKERS = 3;
const LIB = 'src/lib.rs';
const WINDOW = 'src/window.rs';
const AUTH = `        smart_account.require_auth();
`;
const SAVE = `        save(
            e,
            &Key::Config(smart_account.clone(), context_rule_id),
            &config,
        );
`;

/** What it breaks, the file, the code to replace, its replacement, and which occurrence (default: the first). */
type Mutant = [breaks: string, file: string, from: string, to: string, occurrence?: number];
const MUTANTS: Mutant[] = [
  ['install: no account check', LIB, AUTH, ''],
  ['enforce: no account check', LIB, AUTH, '', 1],
  ['uninstall: no account check', LIB, AUTH, '', 2],
  ['set_seller: no account check', LIB, AUTH, '', 3],
  ['remove_seller: no account check', LIB, AUTH, '', 4],
  ['set_default_limit: no account check', LIB, AUTH, '', 5],
  [
    'install: any kind of rule',
    LIB,
    '!matches!(context_rule.context_type, ContextRuleType::CallContract(_))',
    'false',
  ],
  ['install: over an existing one', LIB, 'if e.storage().persistent().has(&key)', 'if false'],
  [
    'install: period 0',
    LIB,
    `install_params.period_ledgers == 0
            || `,
    '',
  ],
  [
    'install: period too long',
    LIB,
    `            || install_params.period_ledgers > MAX_PERIOD
`,
    '',
  ],
  [
    'install: negative default',
    LIB,
    `            || install_params.default_limit < 0
`,
    '',
  ],
  [
    'install: negative seller budget',
    LIB,
    `            || install_params.sellers.values().iter().any(|l| l < 0)
`,
    '',
  ],
  ['install: too many sellers', LIB, 'install_params.sellers.len() > MAX_SELLERS', 'false'],
  ['enforce: no signer needed', LIB, 'authenticated_signers.is_empty()', 'false'],
  ['enforce: budget 0 not refused', LIB, 'if limit == 0', 'if false'],
  [
    'enforce: one unit too strict',
    LIB,
    'after.is_none_or(|t| t > limit)',
    'after.is_none_or(|t| t >= limit)',
  ],
  [
    'enforce: one unit too loose',
    LIB,
    'after.is_none_or(|t| t > limit)',
    'after.is_none_or(|t| t > limit.saturating_add(1))',
  ],
  [
    'enforce: overflow accepted',
    LIB,
    'after.is_none_or(|t| t > limit)',
    'after.is_some_and(|t| t > limit)',
  ],
  [
    'enforce: old spending ignored',
    LIB,
    'window::total(&slots).and_then(|t| t.checked_add(amount))',
    'Some(amount)',
  ],
  [
    'enforce: payment not recorded',
    LIB,
    `        e.storage().temporary().set(&key, &slots);
`,
    '',
  ],
  [
    'enforce: stored one slot too short',
    LIB,
    'config.period_ledgers + window::slot_len(config.period_ledgers)',
    'config.period_ledgers',
  ],
  [
    'enforce: storage not extended',
    LIB,
    `        e.storage().temporary().extend_ttl(&key, keep, keep);
`,
    '',
  ],
  ['enforce: zero payment stored', LIB, 'if amount == 0', 'if false'],
  [
    'enforce: rules share a budget',
    LIB,
    'Key::Spent(smart_account, context_rule.id, seller)',
    'Key::Spent(smart_account, 0, seller)',
  ],
  [
    'enforce: sellers share a budget',
    LIB,
    'let key = Key::Spent(smart_account, context_rule.id, seller);',
    'let key = Key::Spent(smart_account.clone(), context_rule.id, smart_account);',
  ],
  [
    'enforce: pays the contract rent',
    LIB,
    `        let config = load(e, &smart_account, context_rule.id);
        let limit = config.sellers.get(seller.clone());
        let limit`,
    `        e.storage().instance().extend_ttl(EXTEND_BELOW, EXTEND_TO);
        let config = load(e, &smart_account, context_rule.id);
        let limit = config.sellers.get(seller.clone());
        let limit`,
  ],
  [
    'enforce: emits an event',
    LIB,
    `        // Moves nothing, so there is nothing to record.
`,
    `        SiteBudgetUninstalled { smart_account: e.current_contract_address(), context_rule_id: 0 }.publish(e);
`,
  ],
  [
    'uninstall: settings kept',
    LIB,
    `        e.storage().persistent().remove(&key);
`,
    '',
  ],
  [
    'uninstall: works when not installed',
    LIB,
    `        load(e, &smart_account, context_rule.id);
`,
    '',
  ],
  ['set_seller: negative budget', LIB, 'if limit < 0', 'if false'],
  ['set_seller: too many', LIB, 'if config.sellers.len() > MAX_SELLERS', 'if false'],
  ['set_default_limit: negative', LIB, 'if default_limit < 0', 'if false'],
  [
    'transfer: another token',
    LIB,
    `rule.context_type != ContextRuleType::CallContract(contract.clone())
        || `,
    '',
  ],
  [
    'transfer: any function',
    LIB,
    `        || *fn_name != symbol_short!("transfer")
`,
    '',
  ],
  [
    'transfer: any number of arguments',
    LIB,
    `        || args.len() != 3
`,
    '',
  ],
  ['transfer: negative amount', LIB, '(amount >= 0)', 'true'],
  [
    'transfer: muxed payee not understood',
    LIB,
    'let to = MuxedAddress::try_from_val(e, &args.get(1)?).ok()?;',
    'let to = Address::try_from_val(e, &args.get(1)?).ok()?; let to = MuxedAddress::from(to);',
  ],
  [
    'settings not renewed by a payment',
    LIB,
    `    e.storage()
        .persistent()
        .extend_ttl(&key, EXTEND_BELOW, EXTEND_TO);
`,
    '',
  ],
  [
    'settings stored for the minimum',
    LIB,
    `    e.storage()
        .persistent()
        .extend_ttl(key, EXTEND_BELOW, EXTEND_TO);
`,
    '',
  ],
  ['window: a slot dropped early', WINDOW, 's.index < oldest', 's.index <= oldest'],
  [
    'window: a ledger too long',
    WINDOW,
    'now.saturating_sub(period.saturating_sub(1))',
    'now.saturating_sub(period)',
  ],
  [
    'window: a ledger too short',
    WINDOW,
    'now.saturating_sub(period.saturating_sub(1))',
    'now.saturating_sub(period.saturating_sub(2))',
  ],
  [
    'window: nothing dropped',
    WINDOW,
    `        slots.pop_front();
`,
    `        break;
`,
  ],
  [
    'window: more slots than promised',
    WINDOW,
    'period.div_ceil(SLOTS).max(1)',
    '(period / SLOTS).max(1)',
  ],
  [
    'window: payments put in the wrong slot',
    WINDOW,
    'Some(last) if last.index == index',
    'Some(last) if last.index <= index',
  ],
  ['window: a slot replaced, not added to', WINDOW, 'amount: last.amount + amount', 'amount'],
  [
    'enforce: accounts share a budget',
    LIB,
    'let key = Key::Spent(smart_account, context_rule.id, seller);',
    'let key = Key::Spent(seller.clone(), context_rule.id, seller);',
  ],
  [
    'enforce: rules share settings',
    LIB,
    `let config = load(e, &smart_account, context_rule.id);
        let limit`,
    `let config = load(e, &smart_account, 1);
        let limit`,
  ],
  ['set_seller: not saved', LIB, SAVE, ''],
  ['remove_seller: not saved', LIB, SAVE, '', 1],
  ['set_default_limit: not saved', LIB, SAVE, '', 2],
  [
    'install: no event',
    LIB,
    `            params: install_params,
        }
        .publish(e);`,
    `            params: install_params,
        };`,
  ],
  [
    'uninstall: no event',
    LIB,
    `            context_rule_id: context_rule.id,
        }
        .publish(e);`,
    `            context_rule_id: context_rule.id,
        };`,
  ],
  [
    'set_seller: no event',
    LIB,
    `            limit: Some(limit),
        }
        .publish(e);`,
    `            limit: Some(limit),
        };`,
  ],
  [
    'remove_seller: no event',
    LIB,
    `            limit: None,
        }
        .publish(e);`,
    `            limit: None,
        };`,
  ],
  [
    'set_default_limit: no event',
    LIB,
    `            default_limit,
        }
        .publish(e);`,
    `            default_limit,
        };`,
  ],
  [
    'enforce: default budget ignored',
    LIB,
    `let limit = limit.unwrap_or(config.default_limit);
        if limit == 0`,
    `let limit = limit.unwrap_or(0);
        if limit == 0`,
  ],
  [
    'enforce: the list ignored',
    LIB,
    `let limit = config.sellers.get(seller.clone());
        let limit`,
    `let limit: Option<i128> = None;
        let limit`,
  ],
];

function mutate(text: string, [breaks, , from, to, occurrence = 0]: Mutant): string {
  const parts = text.split(from);
  if (parts.length < occurrence + 2)
    throw new Error(`"${breaks}" no longer matches the contract; update it`);
  return parts.slice(0, occurrence + 1).join(from) + to + parts.slice(occurrence + 1).join(from);
}

const copyOptions = { recursive: true, preserveTimestamps: true, mode: constants.COPYFILE_FICLONE };
const work = mkdtempSync(join(tmpdir(), 'site-budget-'));
const buildFolder = (worker: number) => join(work, `target-${worker}`);

/** Copies the contract, with a marker test that proves the tests that ran were this copy's. */
function copyContract(name: string, mutant?: Mutant): string {
  const folder = join(work, name);
  for (const part of ['Cargo.toml', 'Cargo.lock', 'src'])
    cpSync(join(CONTRACT, part), join(folder, part), { recursive: true });
  if (mutant) {
    const file = join(folder, mutant[1]);
    writeFileSync(file, mutate(readFileSync(file, 'utf8'), mutant));
  }
  appendFileSync(join(folder, 'src/test.rs'), `\n#[test]\nfn ran_${name}() {}\n`);
  return folder;
}

function cargoTest(folder: string, worker: number, ...filter: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const env = { ...process.env, CARGO_TARGET_DIR: buildFolder(worker) };
    const cargo = spawn('cargo', ['test', '--', '--test-threads=3', ...filter], {
      cwd: folder,
      env,
    });
    let output = '';
    cargo.stdout.on('data', (data: Buffer) => (output += data.toString()));
    cargo.stderr.on('data', (data: Buffer) => (output += data.toString()));
    cargo.on('error', reject);
    cargo.on('close', () => resolve(output));
  });
}

/** The tests that failed. The slow random ones run only when the others noticed nothing. */
async function failedTests(name: string, worker: number, mutant?: Mutant): Promise<string[]> {
  const folder = copyContract(name, mutant);
  let output = '';
  for (const filter of [['--skip', 'random_payments'], ['random_payments']]) {
    output = await cargoTest(folder, worker, ...filter);
    if (output.includes('could not compile') || !output.includes('test result:'))
      throw new Error(`${mutant?.[0] ?? name}: the tests didn't run\n${output.slice(-2000)}`);
    if (filter[0] === '--skip' && !output.includes(`test test::ran_${name} ... ok`))
      throw new Error(`${name}: another copy's tests ran`);
    if (output.includes('test result: FAILED')) break;
  }
  rmSync(folder, { recursive: true });
  return [...output.matchAll(/^test test::(\S+) \.\.\. FAILED$/gm)].map((match) => match[1] ?? '');
}

async function main(): Promise<void> {
  // Each must still match the contract before anything runs.
  for (const mutant of MUTANTS) mutate(readFileSync(join(CONTRACT, mutant[1]), 'utf8'), mutant);

  const broken = await failedTests('unchanged', 0);
  if (broken.length > 0) throw new Error(`The contract's own tests fail: ${broken.join(', ')}`);
  for (let worker = 1; worker < WORKERS; worker++)
    cpSync(buildFolder(0), buildFolder(worker), copyOptions);

  const missed: string[] = [];
  const queue = MUTANTS.entries();
  await Promise.all(
    Array.from({ length: WORKERS }, async (_, worker) => {
      for (const [index, mutant] of queue) {
        const failed = await failedTests(`mutant_${index}`, worker, mutant);
        if (failed.length === 0) missed.push(mutant[0]);
        console.log(
          `${failed.length > 0 ? 'caught' : 'MISSED'}  ${mutant[0]}  ${failed.slice(0, 2).join(', ')}`,
        );
      }
    }),
  );
  console.log(
    `\n${MUTANTS.length - missed.length} of ${MUTANTS.length} breaks were caught by a test.`,
  );
  if (missed.length > 0) process.exitCode = 1;
}

try {
  await main();
} finally {
  rmSync(work, { recursive: true, force: true });
}
