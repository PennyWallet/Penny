/**
 * `limits --on-chain`: what the wallet's own contract rules say, read from the chain and not from this terminal's
 * files, so anyone can check any Penny wallet. It also says which limits are not on-chain, and how to read the
 * same state with Stellar's own CLI.
 *
 * Roadmap: R9.71, R9.77 · Req: L1, L3, L8 · Design: ARCHITECTURE.md §5
 */
import {
  DAILY_LIMIT_LEDGERS,
  formatUsdc,
  PennyError,
  type NamedRule,
  type PennyConfig,
  type RuleReader,
  type SellerUsageData,
  type SpendingLimitData,
} from '@penny/core';

export interface LimitsIo {
  listRules(contractId: string): Promise<NamedRule[]>;
  rules: RuleReader;
  reader: {
    spendingLimitData(ruleId: number): Promise<SpendingLimitData & { ledger: number }>;
    sellerUsage?: (ruleId: number, seller: string) => Promise<SellerUsageData>;
  };
}

const contract = (id: string) => `https://stellar.expert/explorer/testnet/contract/${id}`;
const every = (ledgers: number) =>
  `every ${ledgers} ledgers${ledgers === DAILY_LIMIT_LEDGERS ? ' (about a day)' : ''}`;

/** Spent inside the policy's rolling window, as the policy counts it. */
function spentIn(data: SpendingLimitData & { ledger: number }): bigint {
  return data.spending_history
    .filter((e) => e.ledger_sequence + data.period_ledgers >= data.ledger)
    .reduce((sum, e) => sum + e.amount, 0n);
}

/** Who a rule may pay and how much each may take, from our seller policy. */
async function sellerLines(io: LimitsIo, wallet: string, ruleId: number): Promise<string[]> {
  const read = io.reader.sellerUsage;
  const config = await io.rules.getSellers?.(wallet, ruleId);
  if (config === undefined || read === undefined)
    throw new PennyError('NETWORK_ERROR', 'Could not read the approved sellers');
  const { budgets, defaultLimit, periodLedgers } = config;
  const each = await Promise.all(
    [...budgets].map(async ([seller, most]) => {
      const { spent } = await read(ruleId, seller);
      return `    ${seller}  up to ${formatUsdc(most)} USDC, ${formatUsdc(spent)} spent`;
    }),
  );
  const together = [...budgets.values()].reduce((sum, b) => sum + b, 0n);
  return [
    defaultLimit === 0n
      ? `  Sellers: only these, ${formatUsdc(together)} USDC at most together ${every(periodLedgers)}`
      : `  Sellers: any, up to ${formatUsdc(defaultLimit)} USDC each ${every(periodLedgers)}, and these:`,
    ...each,
  ];
}

export async function onChainLimits(
  io: LimitsIo,
  wallet: string,
  config: Pick<PennyConfig, 'spendingLimitPolicy' | 'siteBudgetPolicy' | 'usdcSac'>,
): Promise<string[]> {
  const { spendingLimitPolicy, siteBudgetPolicy } = config;
  const rules = await io.listRules(wallet);
  const lines = [`Wallet ${wallet}`, `  ${contract(wallet)}`];
  /** The first rule with a limit, as a call anyone can make without Penny. */
  let example: { rule: number; policy: string; read: string } | undefined;
  for (const rule of [...rules].sort((a, b) => a.id - b.id)) {
    lines.push('', `Rule ${rule.id} · ${rule.name}`);
    if (rule.context_type.tag !== 'CallContract') {
      lines.push('  A passkey, no spending limit. Penny uses it only to add and remove devices.');
      continue;
    }
    const { values } = rule.context_type;
    const target = String(Array.isArray(values) ? values[0] : values);
    lines.push(`  May call only ${target === config.usdcSac ? 'the USDC contract' : target}`);
    const limited = rule.policies.includes(spendingLimitPolicy);
    if (limited) {
      const data = await io.reader.spendingLimitData(rule.id);
      lines.push(
        `  Limit: ${formatUsdc(data.spending_limit)} USDC ${every(data.period_ledgers)}`,
        `  Spent in that window: ${formatUsdc(spentIn(data))} USDC`,
      );
      example ??= { rule: rule.id, policy: spendingLimitPolicy, read: 'get_spending_limit_data' };
    }
    if (siteBudgetPolicy !== undefined && rule.policies.includes(siteBudgetPolicy)) {
      lines.push(...(await sellerLines(io, wallet, rule.id)));
      example ??= { rule: rule.id, policy: siteBudgetPolicy, read: 'get_config' };
    } else lines.push(limited ? '  Sellers: any' : '  NO spending limit that Penny knows');
  }
  lines.push(
    '',
    'On-chain, whatever the software does: the limits and sellers above.',
    'Checked only by Penny, not on-chain: --max, the 0.10 USDC auto-pay limit, 1 USDC per site a day, trusted sites, approved shops.',
  );
  if (example !== undefined)
    lines.push(
      '',
      `Read rule ${example.rule}'s limit without Penny, with Stellar's own CLI (any funded testnet account as the source):`,
      `  stellar contract invoke --network testnet --send=no --source-account <G…> --id ${example.policy} -- ${example.read} --context_rule_id ${example.rule} --smart_account ${wallet}`,
    );
  return lines;
}
