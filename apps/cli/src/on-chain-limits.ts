/**
 * `limits --on-chain`: what the wallet's own contract rules say, read from the chain and not from this terminal's
 * files, so anyone can check any Penny wallet. It also says which limits are not on-chain, and how to read the
 * same state with Stellar's own CLI.
 *
 * Roadmap: R9.71 · Req: L1, L3, L8 · Design: ARCHITECTURE.md §5
 */
import {
  DAILY_LIMIT_LEDGERS,
  formatUsdc,
  PennyError,
  type NamedRule,
  type PennyConfig,
  type RuleReader,
  type SpendingLimitData,
} from '@penny/core';

export interface LimitsIo {
  listRules(contractId: string): Promise<NamedRule[]>;
  rules: RuleReader;
  reader: { spendingLimitData(ruleId: number): Promise<SpendingLimitData & { ledger: number }> };
}

const contract = (id: string) => `https://stellar.expert/explorer/testnet/contract/${id}`;

/** Spent inside the policy's rolling window, as the policy counts it. */
function spentIn(data: SpendingLimitData & { ledger: number }): bigint {
  return data.spending_history
    .filter((e) => e.ledger_sequence + data.period_ledgers >= data.ledger)
    .reduce((sum, e) => sum + e.amount, 0n);
}

export async function onChainLimits(
  io: LimitsIo,
  wallet: string,
  config: Pick<PennyConfig, 'spendingLimitPolicy' | 'siteBudgetPolicy' | 'usdcSac'>,
): Promise<string[]> {
  const rules = await io.listRules(wallet);
  const lines = [`Wallet ${wallet}`, `  ${contract(wallet)}`];
  let example: number | undefined;
  for (const rule of [...rules].sort((a, b) => a.id - b.id)) {
    lines.push('', `Rule ${rule.id} · ${rule.name}`);
    if (rule.context_type.tag !== 'CallContract') {
      lines.push('  A passkey, no spending limit. Penny uses it only to add and remove devices.');
      continue;
    }
    const { values } = rule.context_type;
    const target = String(Array.isArray(values) ? values[0] : values);
    lines.push(`  May call only ${target === config.usdcSac ? 'the USDC contract' : target}`);
    if (!rule.policies.includes(config.spendingLimitPolicy)) {
      lines.push('  NO spending limit that Penny knows');
      continue;
    }
    example ??= rule.id;
    const data = await io.reader.spendingLimitData(rule.id);
    const every =
      data.period_ledgers === DAILY_LIMIT_LEDGERS
        ? `${data.period_ledgers} ledgers (about a day)`
        : `${data.period_ledgers} ledgers`;
    lines.push(`  Limit: ${formatUsdc(data.spending_limit)} USDC every ${every}`);
    lines.push(`  Spent in that window: ${formatUsdc(spentIn(data))} USDC`);
    if (config.siteBudgetPolicy === undefined || !rule.policies.includes(config.siteBudgetPolicy)) {
      lines.push('  Sellers: any');
      continue;
    }
    if (io.rules.getSellers === undefined)
      throw new PennyError('NETWORK_ERROR', 'Could not read the approved sellers');
    const { budgets, defaultLimit } = await io.rules.getSellers(wallet, rule.id);
    lines.push(defaultLimit === 0n ? '  Sellers: only these' : '  Sellers: any, and these:');
    for (const [seller, most] of budgets)
      lines.push(`    ${seller}  up to ${formatUsdc(most)} USDC`);
  }
  lines.push(
    '',
    'On-chain, whatever the software does: the limits and sellers above.',
    'Checked only by Penny, not on-chain: --max, the 0.10 USDC auto-pay limit, 1 USDC per site a day, trusted sites, approved shops.',
  );
  if (example !== undefined)
    lines.push(
      '',
      `Read rule ${example}'s limit without Penny, with Stellar's own CLI (any funded testnet account as the source):`,
      `  stellar contract invoke --network testnet --send=no --source-account <G…> --id ${config.spendingLimitPolicy} -- get_spending_limit_data --context_rule_id ${example} --smart_account ${wallet}`,
    );
  return lines;
}
