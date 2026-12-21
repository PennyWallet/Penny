# Architecture Essentials: Penny

> Quick reference for coding agents. Full detail: `ARCHITECTURE.md`. Product scope: `PRD.md`.
> If this file and ARCHITECTURE.md disagree, ARCHITECTURE.md wins; then update this file.
> **Roadmap rule:** every contribution (any commit, PR or agent turn that changes a file) must update `ROADMAP.md` in the same change: task status, evidence, new tasks, progress counts and one update-log line. See `ROADMAP.md` → "The roadmap rule".
> Also: `ROADMAP.md` (tasks and status) · `Constraints.md` (never touch) · `project_structure.md` (where files go) · `Decision.md` (why) · `FLOW.md` (data, auth and state flows).

## What it is
- A wallet that pays **HTTP 402** requests (**x402** and **MPP charge**) on **Stellar testnet** in **USDC**.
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
10. **Testnet only. No secrets in git.** The relayer API key stays in the merchants server (`/relay`).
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
- `contracts/site-budget` (P1) · `scripts/` (`setup.ts`, `integration.ts`)
- Imports flow `apps → packages`; `core` never imports `ui` or the apps.

## On-chain model
- One smart account (C-address) per user.
- Rule `owner`: `Default` context, **passkey** signer. Admin only (add/revoke devices, change caps).
- Rule `dev:<id>` per surface: `CallContract(USDC SAC)`, **Ed25519 device key**, **spending-limit policy** (5 USDC/day web and extension, 1 USDC/day CLI) [+ site-budget policy, P1].
- Revoke = remove the `dev:<id>` rule (passkey, in the PWA).
- Signature expiry: `min(merchant timeout, 120 s)`, converted to ledgers from recent close times.
- Fallback if smart-account payers fail (spike): `Delegated(G)` signers → per-device "pocket" float.

## Core pipeline
- `penny.fetch(url, init, { approver, surface })`, GET only for the extension's page-load flow
- → 402? (final URL after redirects) → detect → parse → **validate** → `PaymentRequest`
- → `decide()` → `auto | ask(reason) | deny(reason)`
- → approve if `ask` → **queue** (one in flight per device, reserve amount) → persist receipt → **sign once** → retry → `Receipt`
- Outcomes: `settled` · `paid_not_delivered` · `failed` (price changed → re-ask) · `unknown` (reconcile by tx hash)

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
- **Extension**: background worker owns core and keys; page-load **GET** 402 → re-fetch, parse, decide, sign once → **single-use DNR header rule → reload**. One approval window per origin; mute after 3 rejections; badge for unpayable items; off in incognito; reconcile in-flight receipts on startup.
- **CLI (P1)**: `login [--print]`, `pay <url> [--max] [--yes]`, `balance`, `limits`, `history`.
- **Merchants** (:8787): `/article` x402 0.05 · `/ai/answer` MPP 0.02 · `/files` x402 0.25 · `/drain` (P1) · `POST /faucet` 2 USDC · `POST /relay` · `GET /health`.

## Known traps
- `bigint` breaks `JSON.stringify` and `chrome.runtime` messages: always `AmountStr` at boundaries.
- G-address merchants need a USDC **trustline** or settlement fails.
- The MV3 worker can die at any time: persist before signing, reconcile on startup.
- Ledgers got faster in Protocol 28: never use fixed ledger counts for expiry.
- Don't trust the pairing callback alone; check the rule on-chain.
- Shared testnet services (facilitator, relayer, RPC) can be down: check `/health` before debugging our code.

## Open [VERIFY] items (day 1 spike)
- **MPP on SDK 17.4 (exception X2):** `@stellar/mpp` 0.7.1 declares SDK 15 and `mppx` pulls in `viem`. Installed under the 17.4 pin; it loads and type-checks offline. **R2.06 must prove a charge settles on testnet.** Never import `viem` ourselves.
- Facilitator and MPP server accept a **C-address** payer with smart-account signatures, with correct fee estimates.
- Spending-limit policy: period unit, readable usage, counts a SAC transfer in third-party-submitted auth.
- The kit can sign with a non-extractable WebCrypto Ed25519 key through a callback.
- Exact x402 v2 and MPP header names (take them from the libraries).
- DNR header injection on reload works with the merchants.
- Stellar CLI `stellar-<name>` plugin resolution (P1).

## Commands
- `pnpm setup` → works on an empty testnet: keys, friendbot, trustlines, faucet USDC, contract checks, TTLs, `.env`
- `pnpm demo` → health check, merchants + PWA + extension build
- `pnpm test` (unit) · `pnpm test:integration` (testnet, needs `.env`)

## Out of scope (MVP)
- Mainnet, fiat ramps, MPP sessions, SDK and in-page provider, non-GET payments in the extension, native mobile apps, cross-surface sync, store publishing.
