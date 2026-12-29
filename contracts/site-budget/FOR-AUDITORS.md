# For an auditor: `site-budget`

**Nobody outside this project has reviewed this contract.** This page is preparation for someone who will: what to read, what it must guarantee and which test checks that, what we found ourselves, and where we would look first.

## What it does
It is a policy for OpenZeppelin smart accounts on Soroban. When a device asks the account to pay, the account calls `enforce`. The policy reads who gets paid and how much, compares that with the seller's budget for the period, and either records the payment or refuses it. Settings, functions and error codes are in the [README](README.md); the reasons are in [decisions D46 to D48](../../Decision.md).

On a terminal paired with `stellar-pay login --seller`, this contract is the only limit on the device's key. If it is wrong, nothing behind it stops the device before the wallet is empty.

## What to read
| File | Lines of code | Holds |
|---|---|---|
| `src/lib.rs` | 303 | `install`, `enforce`, `uninstall`, the seller list, errors and events |
| `src/window.rs` | 35 | The rolling period |
| `src/account.rs` | 27 | OpenZeppelin's types, copied by hand |

- One dependency, `soroban-sdk` 30.0.0. No `unsafe`, and no calls to other contracts.
- No admin, no upgrade and no pause. A bug can't be fixed in place: every owner would have to pair again with a new contract.
- One copy on testnet serves every wallet: `CALSMEJ52JJN3RNXN6OI2KUPGOCLSYSYS63Q7MG2R46NYCPBSI7XGPKD`. Data is stored per account and rule.
- Its code has the SHA-256 `924dcfe86a16e73c53517e3d90d51ddf9abd4664802e500ee18295df86aa912c` (14,760 bytes). With Rust 1.100.0 and Stellar CLI 30.1.0, this gives the same hash:

```bash
stellar contract build
shasum -a 256 target/wasm32v1-none/release/site_budget.wasm
```

We trust two things outside this folder: the smart account (OpenZeppelin `stellar-accounts` v0.8.0; they had a v0.7.0 release candidate audited) and the token (Stellar's own contract for USDC).

## Who can do what
| Who | Can | Can't |
|---|---|---|
| The owner's passkey | Add, change and remove the policy | |
| A device's key, also if it is stolen or its agent is tricked | Pay listed sellers, each up to its budget per period, until the owner revokes it | Pay anyone else, call anything but `transfer`, or change its own list |
| A listed seller | Receive its budget | Take money: each payment needs the device's signature |
| A shop's facilitator, or an RPC server | Refuse or delay a payment | Change the payee or the amount, which are signed |
| Whoever deployed the contract | Nothing special | |
| Anyone | Read every list, budget and total. They are public on the chain | Write |

## What it must guarantee
| | Tests in `src/test.rs` |
|---|---|
| Only `transfer` of the rule's token passes, never with a negative amount | `only_plain_transfers_of_the_rules_token` |
| At least one of the rule's signers has signed | `needs_a_signer` |
| In any stretch of `period_ledgers` ledgers, a seller gets no more than its budget | `budget_boundary`, `spending_leaves_the_window_never_early`, `a_payment_counts_until_a_period_after_its_slot_ended`, both `random_…` tests |
| A seller with a budget of 0 gets nothing, and neither does an unlisted one when `default_limit` is 0 | `approved_sellers_only`, `a_zero_budget_blocks_one_seller` |
| Sellers, accounts and rules never share a budget | `sellers_accounts_and_rules_do_not_share_a_budget` |
| Numbering an address (a muxed account) doesn't give a new budget | `a_muxed_payee_shares_its_accounts_budget` |
| Only the account can write | `everything_that_writes_needs_the_account` |
| Changing a budget, or removing and adding the policy with the same period, doesn't forget what was spent | `changing_a_budget_keeps_what_was_spent`, `reinstalling_does_not_refill_a_budget` |
| Stored spending lives longer than the period it counts for | `stored_spending_outlives_the_window` |
| A refused payment leaves nothing behind | `a_refused_payment_is_not_counted` |
| Very large amounts can't wrap around | `a_huge_amount_cannot_wrap_around` |
| Bad settings are refused | `bad_settings_are_refused` |
| Storage stays bounded: 50 sellers, 25 slots each | `the_list_has_a_maximum`, `storage_stays_small_however_many_payments` |
| A payment emits no event and doesn't pay the contract's own rent, or shops' facilitators would refuse it | `a_payment_emits_no_event`, `nobody_who_uses_it_pays_the_contracts_rent` |
| Settings are kept for 30 days, and each payment renews them | `settings_are_kept_thirty_days_and_a_payment_renews_them` |
| Every change by the owner emits an event | `every_change_by_the_owner_emits_its_event` |

## What we found ourselves
| | Severity, by our own estimate | State |
|---|---|---|
| **1. Adding the policy back on the same rule with another period misreads old spending.** Slots are numbered by the period they were stored under. With a shorter period, spending is forgotten at once. With a longer one it keeps counting, and the seller can get stuck until its entry expires | Low: only the owner can do it, and Penny always uses one day | Open, and shown by `adding_it_back_with_another_period_misreads_old_spending`. A fix changes the code, so it waits for the next version |
| **2. The first version paid the contract's rent during a payment**, which put it over a facilitator's fee limit | Payments refused, no money at risk | Fixed before anyone used it |
| **3. Six gaps in the tests.** The contract was right, but no test would have noticed if it stopped checking that the call is `transfer`, stopped refusing to remove a policy that isn't there, or left out one of the owner's four events | None in the contract | Tests added |

## Limits by design
- **There is no total.** Sellers' budgets add up. Penny shares the daily limit among them when it installs the policy, and the terminal checks the shares on the chain before it accepts the pairing.
- **A day is 17,280 ledgers, not 24 hours.** On testnet that was exactly 24.0 hours on 2026-12-28, at 5 seconds a ledger. If the network speeds up, budgets come back sooner.
- **A new pairing is a new rule, with new budgets.** Only the passkey can add one.
- **A payment can count for up to one slot too long** (an hour, for a day). It never counts too short.
- **Taking a blocked seller off the list** gives it the default budget again, not zero.
- **Somebody has to pay the contract's rent.** The copy on testnet is paid until June 2027. After that payments fail until someone restores it, which anyone can do.

## Where we would look first
1. **The signer check.** OpenZeppelin's account checks every signature it is given, but it doesn't insist on one when the rule has a policy. That is left to `enforce`, which accepts any one of the rule's signers.
2. **`from` is not compared with the account.** For a Stellar asset contract they are always the same. Should it be refused anyway when they differ?
3. **`account.rs` against the original.** A difference should make every call fail and never let one through. Is that true for each field?
4. **Both ends of the window** in `window.rs`: `prune` rounds down, `slot_len` rounds up.
5. **Expired storage.** Spending is temporary storage and disappears, so it has to outlive the period. Settings are persistent storage: we rely on the network never reporting an archived entry as missing.
6. **Several payments in one authorization.** Each is checked in turn and should see the ones before it. We tested this with separate calls, not through a real account.

## How it was tested
- **25 tests**, with `cargo test`. Two of them compare random payments with a simple model that remembers every payment: 2,000 to one seller, then 1,000 steps with three sellers while the owner changes budgets and removes and adds the policy. The second also passed with 20 different seeds (`SEEDS=20 cargo test random`).
- **Breaking it on purpose.** [`scripts/contract-mutants.ts`](../../scripts/contract-mutants.ts) makes 58 small changes to a copy of the contract, one at a time: a check removed, a comparison one off, a change not saved. A test has to fail for each one, and does. That is how we found the six gaps above. From the root of the repo, in about three minutes:

  ```bash
  pnpm --filter @penny/scripts exec tsx contract-mutants.ts
  ```

- **On testnet, inside a real account:** paid, refused, changed and removed. The transactions are in [`docs/spike-notes.md`](../../docs/spike-notes.md), under R8.01, and the [README](README.md) says how to repeat it.
- **Tools:** `cargo clippy` with warnings as errors, and `cargo fmt`. `cargo audit` names four crates: `curve25519-dalek` 4.1.4 and `crypto-bigint` have known vulnerabilities, `chrono` and `paste` are unmaintained. None is in the contract's own build: three come with the SDK's test tools, and `chrono` is only listed in the lock file.
- **Not done:** a static analyser made for Soroban, coverage-guided fuzzing, formal verification, and any review from outside. GitHub runs `cargo test --locked` on every pull request in the hub (`.github/workflows/ci.yml`).
