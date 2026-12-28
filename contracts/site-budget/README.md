# site-budget: per-seller budgets, enforced on-chain

A Soroban policy for OpenZeppelin smart accounts (`stellar-accounts` v0.8.0). It sits on a device's rule and decides who the device can pay, and how much each seller can take per period. It works alone, or next to OpenZeppelin's spending-limit policy, which caps the total; then both have to pass.

**Status:** proven on testnet with real smart accounts, and used by `stellar-pay login --seller`: that terminal can pay only the sellers you approved ([Decision D47](../../Decision.md)). There it is the rule's only policy: the sellers share the terminal's daily limit, so together they can't pass it, and standard x402 shops accept the payments ([D48](../../Decision.md)). Other devices don't carry it. `pnpm run setup` deploys it, and the live site uses one we deployed the same way. Nobody has audited it; [this page](FOR-AUDITORS.md) is ready for someone who will.

## Settings
| Setting | Meaning |
|---|---|
| `sellers` | Up to 50 addresses, each with its own budget per period. A budget of 0 blocks that seller |
| `default_limit` | The budget of every other seller. 0 means the device pays approved sellers only |
| `period_ledgers` | A rolling period of up to 30 days (17,280 ledgers a day) |

Amounts are in the token's base units (USDC has 7 decimals).

## Functions
- The smart account calls `install`, `enforce` and `uninstall` (OpenZeppelin's `Policy` interface).
- The owner calls `set_seller`, `remove_seller` and `set_default_limit` through the account. A device's rule covers the token contract only, so its key can't change its own list.
- Anyone can read `get_config` and `get_usage`.

## Behaviour worth knowing
- Only a plain `transfer` of the rule's token passes. Everything else is refused, including `approve`.
- Spending is counted in 24 slots per period. A payment can count for up to one slot too long (an hour, for a day), never too short. Storage stays the same size however many payments there are.
- It has no total: without a limit next to it, a device can spend every seller's budget. With `default_limit` above 0 that is no limit at all, since anyone counts as a new seller.
- Changing a budget, or removing and adding the policy on the same rule with the same period, doesn't reset what a seller was already paid. Adding it back with another period misreads it: a shorter one forgets it, a longer one counts it for too long. Only the owner can do either, and Penny always uses one day.
- A muxed address counts as the account behind it, so a seller can't get a new budget by numbering its address.
- `enforce` emits no event. x402 facilitators refuse a payment that emits events they don't know.
- The contract never pays its own storage rent. Thirty days of rent for its code costs over 2 XLM, and on a payment it would land on the shop's facilitator. Whoever deploys the contract pays it, and has to renew it.

## Errors
| Code | Name |
|---|---|
| 4300 | `NotInstalled` |
| 4301 | `AlreadyInstalled` |
| 4302 | `InvalidParams` |
| 4303 | `TooManySellers` |
| 4304 | `OnlyCallContractAllowed` |
| 4305 | `NotAllowed` |
| 4306 | `SellerNotApproved` |
| 4307 | `BudgetExceeded` |

## Build and test
Needs Rust with the `wasm32v1-none` target, and Stellar CLI 30 or newer to build.

```bash
cargo test
stellar contract build
```

25 tests cover the limits (exactly at, and one unit over), the rolling period, authorization, malformed calls, events and very large amounts. Two of them compare random payments with a simple model. A script breaks the contract in 58 small ways and checks that a test notices each one.

[For an auditor](FOR-AUDITORS.md) has what the contract must guarantee, which test checks each point, and what we found ourselves.

## Prove it on testnet
With `pnpm run setup` done and `pnpm demo` running, from the repo root:

```bash
pnpm --filter @penny/scripts exec tsx site-budget.ts --wasm ../contracts/site-budget/target/wasm32v1-none/release/site_budget.wasm
```

It deploys the policy, makes a new wallet with a software passkey, approves one demo shop and pays through Penny's normal pipeline. The transactions of the last run are in [`docs/spike-notes.md`](../../docs/spike-notes.md).
