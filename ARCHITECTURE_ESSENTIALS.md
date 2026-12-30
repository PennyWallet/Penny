# Architecture Essentials: Penny

> Quick reference for coding agents. Full detail: `ARCHITECTURE.md`. Product scope: `PRD.md`.
> If this file and ARCHITECTURE.md disagree, ARCHITECTURE.md wins; then update this file.
> **Roadmap rule:** every contribution (any commit, PR or agent turn that changes a file) must update `ROADMAP.md` in the same change: task status, evidence, new tasks, progress counts and one update-log line. See `ROADMAP.md` → "The roadmap rule".
> Also: `ROADMAP.md` (tasks and status) · `Constraints.md` (never touch) · `project_structure.md` (where files go) · `Decision.md` (why) · `FLOW.md` (data, auth and state flows).

## What it is
- A wallet that pays **HTTP 402** requests on **Stellar testnet** in **USDC**: **x402** (P0) and **MPP charge** (P1, built, D38; only at shops that accept smart-account payers).
- **For developers whose agents and scripts pay** (D37): a budget the agent can't exceed. People paying in a browser come second.
- Surfaces: **PWA** (P0, primary, holds the passkey) · **MV3 extension** (P0) · **CLI** `stellar-pay` (P1) · SDK/provider (P2, don't build).

## Non-negotiable rules
1. **Limits live on-chain.** The daily cap is an OZ spending-limit policy on the smart account. Client checks are UX and defense in depth.
2. **All protocol, decision and signing logic is in `packages/core`.** Apps are thin. `core` has no DOM imports (inject a `Platform`).
3. **Both protocols = sign one Soroban auth entry for `USDC.transfer(wallet → payTo, amount)`.** Adapters only encode and decode.
4. **Use the official libraries**: `smart-account-kit`, `@x402/stellar`, `@stellar/mpp` with `mppx`. Don't hand-roll protocol parsing or auth digests.
5. **Money is `bigint` inside core and a decimal string of base units (`AmountStr`) at every boundary** (messages, storage, HTTP, files). USDC has 7 decimals. Never floats.
6. **Match assets by SAC contract ID**, never by code alone.
7. **Passkey only in the PWA.** The extension and CLI get device keys by pairing through PWA `/approve`.
8. **Sign only after approval, once per request. Never re-sign on retry**; resend the stored payload.
9. **No passkey payment path.** Over the cap = deny.
10. **Testnet only. No secrets in git.** Fee-paying keys (facilitator, `/relay` sponsor) stay in the merchants server.
11. **Setup must work on an empty testnet.** Never hard-code IDs from our own past deployments.
12. **Every contribution updates `ROADMAP.md`** in the same change (status, evidence, counts, log line).

## Stack (pinned)
- Node **22.13+**, TypeScript **~6.0**, **pnpm 11 workspaces** (no Turborepo; SDK pinned via `overrides` in `pnpm-workspace.yaml`)
- `@stellar/stellar-sdk` **17.4.x** (one copy), `smart-account-kit` **0.11.x**, account WASM **stellar-accounts v0.8.0** (`c514d35e…`)
- PWA: Vite + React 19 + Tailwind + vite-plugin-pwa · Extension: **WXT** (MV3) + React · CLI: commander
- Merchants: **Hono 4** · Storage: **Dexie** (browser), JSON file (CLI) · Tests: **Vitest** + scripted testnet run
- P1 contract: Rust `soroban-sdk` 30.0.0, Stellar CLI 30.0.1

## Layout
- **Multi-repo (D20):** hub `PennyWallet/Penny` + submodules `Penny-core` (`packages/`), `Penny-web`, `Penny-extension`, `Penny-merchants` (`apps/*`). Clone with `--recurse-submodules`; one pnpm workspace.
- `apps/web` · `apps/extension` · `apps/cli` (P1) · `apps/merchants`
- `packages/core` (includes config) · `packages/ui`
- `contracts/site-budget` (Rust per-seller policy, D46) · `scripts/` (`setup.ts`, `integration.ts`)
- Imports flow `apps → packages`; `core` never imports `ui` or the apps.

## On-chain model
- One smart account (C-address) per user.
- Rule `owner`: `Default` context, **passkey** signer. Admin only (add/revoke devices; changing a cap isn't built, R8.04).
- Rule `owner:backup` (optional, D36): a second passkey, alone in its own rule. Never add it to rule 0: that would need both.
- Rule IDs are never reused and the contract's count is of live rules: list with `Penny.access()`, don't loop to the count.
- Rule `dev:<id>` per surface: `CallContract(USDC SAC)`, **Ed25519 device key**, **one policy**: the spending limit (5 USDC/day web and extension, 1 USDC/day CLI), or on terminals paired with `login --seller` our seller policy alone (approved sellers only, who share the 1 USDC, D46–D48).
- OpenZeppelin's limit emits an event, so only our facilitator settles it. Our seller policy emits none: never put both on one rule, or standard shops refuse the payments (D48).
- Revoke = remove the `dev:<id>` rule (passkey, in the PWA).
- Signature expiry: `min(merchant timeout, 120 s)`, converted to ledgers from recent close times.
- Fallback if smart-account payers fail (spike): `Delegated(G)` signers → per-device "pocket" float.

## Core pipeline
- `penny.fetch(url, init, { approver, surface })`, GET only for the extension's page-load flow
- → 402? (final URL after redirects) → detect → parse → **validate** → `PaymentRequest`
- → `decide()` → `auto | ask(reason) | deny(reason)`
- → approve if `ask` → **queue** (one in flight per device, reserve amount) → `decide()` again on current site limits + persist receipt in one locked step (D39) → **sign once** → retry → `Receipt`
- Outcomes: `settled` · `paid_not_delivered` · `unknown` (no answer, or the site refused; price changed → stop, never sign again (D50); reconcile by tx hash, or by nonce, D32, D39) · `failed` (never signed, or the chain shows it didn't land)

## `decide()` order (first match wins)
1. wrong network → deny
2. unsupported asset → deny
3. expired → deny
4. device revoked → deny
5. amount > balance − reserved → deny `insufficient_funds`
6. amount > cap remaining − reserved → deny `over_cap`
7. site spent today + amount > site budget (1 USDC) → deny `site_budget_exceeded`
8. site muted → deny
9. site not trusted or trust expired (30 days) → ask
10. amount > auto-pay limit (0.10) → ask
11. auto-paid this origin < 10 s ago → ask `rate_limited`
12. else → **auto**

## Core types (names only; shapes in ARCHITECTURE.md §7)
- `Amount` / `AmountStr` with `serializeAmount` / `parseAmount`
- `PaymentRequest` `{ protocol, network, origin, displayDomain, resourceUrl, asset, amount, payTo, expiresAt, timeoutSeconds, raw }`
- `Decision` · `SignedPayment` · `Receipt` (`queued|signing|submitted|settled|paid_not_delivered|failed|unknown`)
- `WalletRecord` · `DeviceKey` · `CapUsage` (`estimated` flag) · `SiteRule` (`trusted`, `trustedUntil`, `mutedUntil`, `lastAutoPayAt`) · `Settings`
- `PennyError` with `PennyErrorCode`; the UI maps codes to 5 messages

## Source of truth
- **Chain**: balance, devices, caps, cap usage.
- **Local Dexie** (`receipts`, `devices`, `kv`, `keys`): history and in-flight payments, site rules, settings, device private key.
- No backend database.

## Surface specifics
- **PWA**: `/onboard`, `/`, `/pay?url=`, `/approve` (pairing), `/devices`, `/history`, `/settings`.
- **Pairing**: device shows a 6-char code → PWA `/approve` shows the same code → passkey adds the rule → callback (extension: `externally_connectable`; CLI: loopback; `--print`: paste) → device **verifies on-chain**.
- **Extension**: background worker owns core and keys; page-load **GET** 402 → re-fetch, parse, decide, sign once → **single-use DNR header rule → reload**. One approval window per origin; mute after 3 rejections; `!` badge when a page couldn't be paid (counting paid items inside a page isn't built, R6.10); off in incognito; reconcile in-flight receipts on startup.
- **CLI (built, D35)**: `login [--print] [--seller <url>]…`, `pay <url> [--max] [--yes]`, `balance`, `limits`, `history`, `shops` (optional approved list, client-side, D44). Content on stdout, messages on stderr, exit 3 = refused, 4 = may be paid. Its key is in the Mac's keychain, else a 0600 file (T32).
- **Merchants** (:8787) also runs **our own x402 facilitator** in-process (D23: official scheme, fee ceiling 5M stroops, allows only the spending limit's `spending_limit_enforced` event). `/relay` prepays a seller terminal's storage rent for 90 days (D48).
- **Merchants routes**: `/article` x402 0.05 · `/ai/answer` MPP 0.02 (needs `MPP_SECRET_KEY`) · `/files` x402 0.25 · `/drain` free start page, `/drain/:n` x402 0.09 each (greedy-site demo) · `POST /faucet` 2 USDC · `POST /relay` · `/facilitator/*` (open to other testnet shops, D34) · `POST /rpc` (live web app's reads, D25, D43) · `GET /health`.

## Known traps
- `bigint` breaks `JSON.stringify` and `chrome.runtime` messages: always `AmountStr` at boundaries.
- G-address merchants need a USDC **trustline** or settlement fails.
- The MV3 worker can die at any time: persist before signing, reconcile on startup.
- Ledgers got faster in Protocol 28: never use fixed ledger counts for expiry.
- Don't trust the pairing callback alone; check the rule on-chain.
- Shared testnet services (RPC, friendbot) can be down: check `/health` before debugging our code.
- The x402 library asks Horizon for ledger times before each payment, with no time limit of its own. `limitLedgerTimesWait` gives it one (T34).
- All copies of the shops server share each fee account, so two can use the same account number. Send from there only with `submitAndWait` inside `retryWhenTaken`, or through `settle.ts` (D49).

## [VERIFY] items (day 1 spike): all answered
- ~~MPP on SDK 17.4~~ **Answered: no.** `@stellar/mpp` 0.7.1 crashes on SDK 17.4 and rejects C-address payers, so MPP goes through `mppx` and our facilitator (D38). Never import `viem` ourselves.
- ~~C-address payer~~ **Answered: x402 yes**, if the facilitator allows fees above 50,000 stroops (measured 3.79M first payment, 349k after) and the policy's `spending_limit_enforced` event (R2.13). Our in-process facilitator (D23, R4.12) does both and settled one on testnet (`c9f3df5d…e868`). With only our seller policy the standard facilitator settles it too (D48).
- ~~Spending-limit policy~~ **Answered:** period in ledgers (17280, rolling), usage readable, counts third-party-submitted transfers; over-cap fails on-chain as `Error(Auth, InvalidAction)`.
- ~~WebCrypto key~~ **Answered: yes**, via the kit's `AuthDigestSigner` callback. The kit's storage must be persisted (IndexedDB) or `connectWallet` throws `WalletProvenanceError`.
- ~~Header names~~ **Answered:** x402 v2 `PAYMENT-REQUIRED` / `PAYMENT-SIGNATURE` / `PAYMENT-RESPONSE`.
- ~~DNR header injection~~ **Answered: works** with the merchants: the user's Chrome run paid the article through a single-use header rule + reload (`8c4fc7fd…c540`); no viewer fallback needed.
- ~~Stellar CLI `stellar-<name>` plugin resolution~~ **Answered: works** (CLI 28.1.0): with `stellar-pay` on PATH, `stellar pay …` runs it.

## Commands
- `pnpm run setup` → works on an empty testnet: keys, friendbot, trustlines, faucet USDC, contract checks, TTLs, `.env`
- `pnpm demo` → health check, merchants + PWA + extension build
- `pnpm test` (unit) · `pnpm test:integration` (testnet, needs `.env`)

## Out of scope (MVP)
- Mainnet, fiat ramps, MPP sessions, SDK and in-page provider, non-GET payments in the extension, native mobile apps, cross-surface sync, store publishing.
