# Architecture: Penny

> What and why: `PRD.md`. Short version for agents: `ARCHITECTURE_ESSENTIALS.md`. File-by-file layout: `project_structure.md`. Why each choice: `Decision.md`. Data flows: `FLOW.md`. Off-limits: `Constraints.md`. Tasks and status: `ROADMAP.md`.
> **Roadmap rule:** every contribution (any commit, PR or agent turn that changes a file) must update `ROADMAP.md` in the same change: task status, evidence, new tasks, progress counts and one update-log line. See `ROADMAP.md` → "The roadmap rule".
> Status: design for the hackathon MVP (testnet). Revised 2026-12-21 to apply the pre-mortem changes in §16 (CH1–CH11).
> Items that were marked [VERIFY] have been answered; each says how, with the evidence in `docs/spike-notes.md`.

---

## 1. Design principles

1. **The chain enforces limits; the client only makes them convenient.** The daily cap is an on-chain policy on the smart account. Client checks (auto-pay limit, site trust, site budget, rate limit) are UX and defense in depth. A compromised client can't lose more than the device's cap.
2. **One core, thin surfaces.** All protocol parsing, decisions and signing live in `@penny/core`. The PWA and extension (P0) and the CLI (P1) are adapters around it.
3. **Both protocols reduce to one primitive.** x402 and MPP charge on Stellar both ask the payer to **sign a Soroban authorization entry for a SEP-41 `transfer(from = wallet, to = payee, amount)`**. Penny normalizes both into a `PaymentRequest` and signs that auth entry. Protocol adapters handle only the encoding at each end.
4. **The passkey lives only in the PWA.** Passkeys are bound to the PWA's domain. Every other surface gets its own device key by **pairing** with the PWA (CH1).
5. **Sign once, only after approval, and never re-sign automatically** (CH6, CH7). This prevents double charges and expired signatures.
6. **No custom contract on the critical path.** Use the OpenZeppelin smart account and spending-limit policy through the Smart Account Kit. One small custom Rust policy (per-site budget) is P1, built only if the spike passes (CH11).
7. **The user never pays fees or sees a seed phrase.** Fees are paid by the x402 facilitator, the MPP server's sponsored path, or our own `/relay` sponsor for account operations (D24).
8. **Use the official libraries over hand-parsing:** `@x402/stellar`, `@stellar/mpp` with `mppx`, and `smart-account-kit`.
9. **Rebuildable from an empty testnet** (CH10). Nothing depends on our own past deployments still existing.

---

## 2. System overview

```
                         ┌──────────────────────────── Stellar testnet (Protocol 30) ───────────────────────────┐
                         │                                                                                       │
                         │  Smart account (C-addr, OZ stellar-accounts v0.8.0)                                   │
                         │   ├─ context rule "owner"   : Default        → signer: passkey (WebAuthn verifier)    │
                         │   ├─ context rule "dev:web" : CallContract(USDC SAC) → signer: device key (Ed25519)   │
                         │   │                           policies: spending-limit (cap/period)                    │
                         │   │                                     [+ per-site budget policy, P1, CH11]         │
                         │   ├─ context rule "dev:ext" : … same shape, own cap                                   │
                         │   └─ context rule "dev:cli" : … same shape, own cap (P1)                              │
                         │  USDC SAC (SEP-41)   WebAuthn verifier   Ed25519 verifier   Spending-limit policy    │
                         └──────────▲─────────────────────▲──────────────────────────────▲──────────────────────┘
                                    │ settle (fee paid)    │ deploy / add rule (relayed)  │ settle (sponsored)
                    ┌───────────────┴──────┐   ┌───────────┴──────────┐        ┌──────────┴───────────┐
                    │ x402 facilitator     │   │ /relay fee sponsor    │        │ MPP server (merchant) │
                    │ (merchants, D23)     │   │ (merchants, D24)      │        │ mppx charge (D38)     │
                    └───────────▲──────────┘   └───────────▲──────────┘        └──────────▲───────────┘
                                │ /verify /settle          │                              │
                    ┌───────────┴──────────┐               │                              │
                    │ x402 merchant server │               │                              │
                    └───────────▲──────────┘               │                              │
                                │ HTTP 402 ⇄ retry w/ payment                              │
   ┌────────────────────────────┴──────────────────────────┴──────────────────────────────┴───────────┐
   │                                     @penny/core (TypeScript)                                       │
   │  adapters (x402, mpp) → PaymentRequest → decide() → PaymentQueue → Signer → retry → Receipt         │
   │  WalletService (smart-account-kit)   KeyStore   Store (IndexedDB)   Pairing                         │
   └───────▲─────────────────────────────────────────▲────────────────────────────────▲─────────────────┘
           │                                         │                                │
     apps/web (PWA)  ◄──── pairing (/approve) ────  apps/extension (MV3)        apps/cli (P1)
     passkey owner;                                 top-level GET 402s,          stellar-pay;
     onboarding, dashboard,                         popup approval               file keystore
     /pay links, /approve
```

---

## 3. Tech stack

| Layer | Choice | Notes |
|---|---|---|
| Language | **TypeScript ~6.0** (see Decision.md T18); Rust only for the P1 per-site budget policy | |
| Runtime | **Node 22.13+** | Required by the Stellar JS SDK 17.4 and smart-account-kit; pnpm 11.17 needs 22.13 |
| Monorepo | **pnpm workspaces** (no Turborepo, CH9) | `pnpm -r` / `--filter` is enough |
| Stellar SDK | `@stellar/stellar-sdk` **17.4.x** | Install a single copy, shared with smart-account-kit |
| Smart accounts | `smart-account-kit` **0.11.x**; account WASM `stellar-accounts v0.8.0` (`c514d35e…`); v0.8.0 spending-limit policy | Testnet IDs are in the kit's `docs/deployments-stellar-accounts-0.8-*.md` |
| Fee sponsoring | **Our own sponsor at `/relay` in `apps/merchants`** (D24): the kit's `{func, auth}` submitted with a server-held fee key; deploys of the account WASM and calls into it only | Sponsor key stays server-side |
| x402 | `@x402/stellar` plus the x402 v2 client and server packages; facilitator: **our own, in `apps/merchants`** (official scheme, raised fee ceiling, policy event allowed; D23) | |
| MPP | `mppx`, and `@stellar/mpp`'s charge schema (D38) | Charge intent, **pull** mode, sponsored path |
| Network | Stellar **testnet**, Protocol 30, RPC `https://soroban-testnet.stellar.org` | |
| Asset | Testnet **USDC** SAC `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` | Issuer `GBBD47IF…FLA5` |
| PWA | **Vite + React 19 + TypeScript**, `vite-plugin-pwa`, Tailwind, TanStack Query | |
| Extension | **WXT** (Manifest V3) + React, shares `@penny/ui` with the PWA | Chrome/Chromium only; disabled in incognito |
| Local storage | **Dexie** (IndexedDB) in the browser; JSON file in `~/.config/penny/` for the CLI | |
| CLI (P1) | Node, **commander**, `open`, `qrcode-terminal` | Binary `stellar-pay` |
| Merchant servers | **Hono 4** on Node (`@x402/hono` requires < 5) | Three demo merchants, faucet, `/relay` fee sponsor (D24), health check |
| Testing | **Vitest** (unit) + one scripted testnet integration run (no Playwright, CH9) | |
| Lint/format | ESLint + Prettier, `tsc --noEmit`, gitleaks in CI | |
| P1 contract | Rust, `soroban-sdk` **30.0.0**, Stellar CLI **30.0.1** | Per-site budget policy |

---

## 4. Repository layout

The tree below is one pnpm workspace spread across five GitHub repos (Decision.md D20): the hub `PennyWallet/Penny` holds docs, scripts, contracts, `apps/cli` and the workspace config; `packages/` is `PennyWallet/Penny-core`, and `apps/web`, `apps/extension`, `apps/merchants` are `PennyWallet/Penny-web`, `Penny-extension`, `Penny-merchants`, all mounted as git submodules.

```
penny/
├─ apps/
│  ├─ web/                 # PWA (P0): passkey owner, onboarding, dashboard, /pay, /approve
│  ├─ extension/           # WXT MV3 extension (P0)
│  ├─ cli/                 # stellar-pay (P1)
│  └─ merchants/           # Hono: article (x402), ai (MPP), files (x402), faucet, /relay sponsor, /health
├─ packages/
│  ├─ core/                # adapters, decide(), queue, signer, wallet service, pairing, store interfaces, config (zod)
│  └─ ui/                  # shared React components (ApprovalSheet, CapMeter, ReceiptRow, PairingCode)
├─ contracts/
│  └─ site-budget/         # (P1, CH11) per-site budget policy, Rust
├─ scripts/                # setup.ts (from empty testnet), integration.ts (scripted testnet run)
├─ docs/                   # spike notes, demo screenshots
├─ PRD.md, ARCHITECTURE.md, ARCHITECTURE_ESSENTIALS.md
├─ ROADMAP.md              # every task, status and evidence; updated on every contribution
├─ project_structure.md, Constraints.md, Decision.md, FLOW.md
├─ AGENTS.md, CLAUDE.md    # working instructions for coding agents
└─ README.md               # what it is + "How to run" for judges
```

The file-by-file plan is in **`project_structure.md`**.

**Dependency rule:** `apps/* → packages/*`. `core` imports nothing from `ui` or the apps, and has no DOM dependencies; a platform adapter injects them (§6.8). The SDK package and `window.stellarPay` provider are **P2** and not in the repo for the MVP.

---

## 5. On-chain design

### 5.1 Accounts and rules
One smart account per user, deployed by the Smart Account Kit with the `stellar-accounts v0.8.0` WASM.

| Context rule | Context type | Signers | Policies | Purpose |
|---|---|---|---|---|
| `owner` | `Default` | passkey (External → WebAuthn verifier) | none (signer required) | Admin only: add/remove device rules (changing a cap isn't built, R8.04). **Used only from the PWA.** |
| `dev:<deviceId>` | `CallContract(USDC SAC)` | device key (External → Ed25519 verifier) | exactly one: spending-limit `{ limit, period }`, or our seller policy on a terminal with approved sellers (D48) | Payments from that surface |

- One rule per device key, so caps, usage and revocation are separate per device.
- Default caps: **5 USDC/day** for the PWA and extension, **1 USDC/day** for the CLI.
- **Revoke** = remove the `dev:<id>` rule, signed by the passkey in the PWA.
- **No passkey payment path** (CH2). Payments over the cap are denied. Changing a cap isn't built yet (R8.04).
- Spending-limit policy, as tested on testnet (2026-12-21, spike notes V2): period in ledgers (17280 = 1 day, rolling); usage readable via `get_spending_limit_data`; counts facilitator-submitted transfers; over-cap fails on-chain as `Error(Auth, InvalidAction)`.
- **C-address payers** (B1, B2), as tested on testnet (2026-12-21, spike notes V1): x402 accepts them, but with OpenZeppelin's limit the facilitator needs a fee ceiling above 50,000 stroops and must allow the policy's `spending_limit_enforced` event (R2.13). A rule with only our seller policy needs neither (2026-12-28, D48). MPP 0.7.1 no; MPP moved to P1 (D22), then built without it (D38).
- **Fallback ladder if B1/B2 fail:** (1) device rules use `Delegated(G-address)` signers; (2) if that also fails, each device key becomes a plain G-account "pocket" funded with a small float from the smart account, so the float size is the limit. The README must say which one shipped.

### 5.2 What a payment looks like on-chain
1. The merchant or facilitator builds the transaction: `invokeHostFunction(USDC.transfer(wallet, payTo, amount))`.
2. Auth entry credentials: address = `wallet`, signature = smart-account signature (device-key signature + `context_rule_ids = [dev:<id>]`).
3. During execution the USDC SAC calls `wallet.require_auth()` → `__check_auth` → rule `dev:<id>` → Ed25519 verifier checks the device signature → the rule's one policy records the amount and rejects it over the cap, or for a seller who isn't approved or is over its share.
4. The fee source is the facilitator, MPP server or `/relay` sponsor, never the user.

### 5.3 Auth digest and expiry
- Signers sign the kit's **`auth_digest`** (scheme `preimage-v1` for v0.8.0), never the raw payload. Always sign through the kit's auth-entry API.
- **Expiry is set in seconds, not a fixed ledger count** (CH6): `expirySeconds = min(merchantTimeout ?? 120, 120)`, converted to a ledger number using the average close time of recent ledgers read from RPC. Ledgers got faster in Protocol 28, so fixed ledger counts are wrong.

### 5.4 P1: per-seller budget policy (Rust, CH11, D18, D46)
**The only policy on a terminal's rule when it pairs with `--seller` (D47, D48). Other devices don't carry it.** Interface, errors and build steps: `contracts/site-budget/README.md`.
- It works alone or next to OpenZeppelin's spending-limit policy. Penny uses it alone: that one emits an event on each payment, and standard x402 facilitators refuse it.
- It has no total. Penny keeps to the daily limit by sharing it: each of N sellers gets 1/N, in whole cents (`sellerShare`).
- Settings per `(smart_account, context_rule_id)`: `{ default_limit, period_ledgers, sellers: Map<payee, limit> }`. A listed seller has its own budget; any other gets `default_limit`. `default_limit` 0 means approved sellers only; 1 USDC a day is the per-site budget of L8.
- Spending per `(smart_account, context_rule_id, payee)`, in 24 slots of a rolling period, in temporary storage that outlives the period. It may count up to one slot too long, never too short.
- Only the owner's passkey can change the list: a device's rule covers the USDC contract and nothing else.
- `enforce` emits no event, so any facilitator can settle the payment. It declares about 20,000 stroops, 23,000 the first time, also with 10 sellers; the standard ceiling is 50,000. That needs the storage `/relay` pays ahead (§8.5): without it a new terminal's first payment declares about 390,000.
- The contract doesn't extend its own instance or code. Whoever deploys it pays that rent and renews it. The terminal's own storage is renewed for 90 days when it is added (§8.5).
- Penny installs it with `default_limit` 0. The 1 USDC per-site budget is still client-side on every device (§6.3), and the README says so.

### 5.5 Rebuild from an empty testnet (CH10)
`pnpm run setup` must succeed on a freshly reset testnet. (`pnpm setup` without `run` is pnpm's own built-in command and never reaches our script.)
- Checks first that the RPC answers and is testnet. When a service doesn't answer, setup names it, says why and what to try (`scripts/lib/reach.ts`).
- Generates and friendbot-funds the facilitator, faucet and three merchant accounts. Keys are written to `.env` (mode 600) right after they are generated, so a failure later never loses funded keys; reruns keep them, and `--fresh` replaces them. Hand-entered values (`RELAYER_API_KEY`) always survive a rerun.
- Creates **USDC trustlines** for every G-address that receives USDC (merchants, faucet), then funds the faucet with testnet USDC bought on the **testnet DEX** with friendbot XLM (spike R2.10). If the DEX has no liquidity, setup stops and names the one manual step: send USDC to the faucet address, then rerun.
- `RELAY_SPONSOR_SECRET` is generated and friendbot-funded like the facilitator (D24). `RELAYER_API_KEY` (OZ Channels) is unused in the MVP and left empty.
- Reads shared contract IDs (verifiers, spending-limit policy, account WASM hash) from config, checks they exist on-chain, and fails with a clear message if SDF has redeployed them.
- Creates our seller policy from the hash of its code (`scripts/lib/site-budget-contract.ts`), or reuses the one in `.env`, and **pays its rent for 30 days**. If the code isn't on testnet it uploads a local build with that exact hash; without one, setup finishes and only `login --seller` is off (D47).
- Never relies on IDs or hashes from a previous run. The README's transaction hashes are evidence, not dependencies.

---

## 6. `@penny/core` (the heart of the system)

### 6.1 Pipeline

```
penny.fetch(url, { method: 'GET' })
   │
   ├─ non-GET from the extension's top-level flow → PennyError(UNSUPPORTED_METHOD)   (CH8)
   ▼
fetch → Response 402?  no → return response
   ▼ yes  (use the FINAL url after redirects; E9)
ProtocolRegistry.detect → adapter.parse → validate (amount, payTo, asset; E5, E6) → PaymentRequest
   ▼
decide(req, ctx)  → deny(reason) | ask(reason) | auto            (§6.3)
   ▼ ask → surface Approver UI (one sheet per origin at a time; E15) → approved | rejected
   ▼
PaymentQueue.enqueue(deviceId, req)   — one payment in flight per device; reserve amount (CH4)
   ▼
its turn: re-read site rule + receipts, decide() again, persist Receipt — one step, locked across tabs (D39)
   ├─ now 'ask' → Approver UI, then queue again     ├─ now 'deny' → stop, nothing signed
   ▼
persist Receipt{status:'signing'}  →  Signer.sign(req)  →  persist SignedPayment on the receipt   (B8, CH7)
   ▼
adapter.buildRetry(req, signed) → fetch(url, retryInit)
   ├─ 2xx                 → parseReceipt → status 'settled' → release reservation, refresh cap usage (E4)
   ├─ 402 w/ new price     → status 'unknown' (price_changed) → stop with PRICE_CHANGED; never sign a second payment (E10, D50)
   ├─ any other refusal    → status 'unknown' → the chain decides; the site's word is no proof (D39)
   ├─ settled but non-2xx  → status 'paid_not_delivered' (E11)
   └─ network error after send → status 'unknown' → reconcile by tx hash or signature nonce (D32); retries resend the SAME signed payload (CH7)
```

The public entry point is `penny.fetch(url, init, { approver, surface })`. Everything else is internal.

`createPenny(platform, config, chain)` builds it. `chain: ChainIo` (`reader`, `rules`, `clock`, `lookup`) is injected because spending-limit and rule reads go through the kit, which each app configures; `rpcChainReader` and `rpcLedgerClock` help build it. One device signer lives per device for the instance, so the sign-once guard spans calls.

### 6.2 Protocol adapters

```ts
interface ProtocolAdapter {
  id: 'x402' | 'mpp';
  detect(res: Response): boolean;
  parse(res: Response, finalUrl: string): Promise<PaymentRequest>;
  buildRetry(req: PaymentRequest, signed: SignedPayment, init: RequestInit): RequestInit;
  parseReceipt(res: Response, req: PaymentRequest): Partial<Receipt>;
}
```

| | x402 (v2) | MPP (charge, pull) |
|---|---|---|
| Detect | 402 plus x402 payment requirements (v2 `PAYMENT-REQUIRED` header; v1 JSON body as fallback; verified in spike notes V4) | 402 plus `WWW-Authenticate: Payment …` challenge (verified in spike notes, R8.07) |
| Select option | First `accepts[]` entry where network = `stellar:testnet`, asset contract = USDC SAC, scheme = `exact` | Stellar `charge` challenge on testnet, currency = USDC SAC, `feePayer: true`, accepts a signed transaction (D38) |
| Sign | Soroban auth entry for `transfer` | Same auth entry (pull mode); the server's facilitator rebuilds, sponsors and settles it (D38) |
| Retry | Payment payload header | `Authorization: Payment …` credential |
| Receipt | Settlement response header → transaction hash | `Payment-Receipt` → reference / transaction hash |
| No match | `NO_COMPATIBLE_OPTION`, listing the networks and assets offered (E7) | same |

Validation after parsing (E5, E6): amount must be a positive integer of base units below a sanity ceiling (1,000 USDC); `payTo` must be a valid G or C address and must not be the user's own wallet; the asset must match by **SAC contract ID**.

### 6.3 Decision engine (pure function, fully unit-tested)

```ts
function decide(req: PaymentRequest, ctx: DecisionContext): Decision
```

Checks in order; the first match wins.

| # | Condition | Result |
|---|---|---|
| 1 | `req.network !== ctx.network` | `deny('wrong_network')` |
| 2 | asset not supported | `deny('unsupported_asset')` |
| 3 | `req.expiresAt < now` | `deny('expired')` |
| 4 | `ctx.device.revoked` | `deny('device_revoked')` |
| 5 | `req.amount > ctx.balance - ctx.reserved` | `deny('insufficient_funds')` (E2) |
| 6 | `req.amount > ctx.capRemaining - ctx.reserved` | `deny('over_cap')` (CH2) |
| 7 | `siteSpentToday + req.amount > site.dailyBudget` | `deny('site_budget_exceeded')` (E1) |
| 8 | `site.mutedUntil > now` | `deny('site_muted')` (E15) |
| 9 | site not trusted, or `site.trustedUntil < now` | `ask('untrusted_site')` (E14) |
| 10 | `req.amount > ctx.autoPayLimit` | `ask('over_autopay')` |
| 11 | last auto-payment to this origin was under 10 s ago | `ask('rate_limited')` (E1) |
| 12 | otherwise | `auto` |

- `ctx.reserved` = sum of amounts queued or in flight for this device (CH4).
- `capRemaining` comes from the on-chain policy read (cached 15 s): the policy's `spending_history` entries with `ledger_sequence + period_ledgers >= currentLedger` (rolling window, boundary counted), not `cached_total_spent`. `currentLedger` is the ledger that same read was answered at, so it needs no second call (R7.07). If usage can't be read (B9), it's estimated from local receipts and the UI labels it "estimated." The chain has the final say either way.
- `siteSpentToday` comes from local receipts for that origin.
- `ask` is never auto-approved. The approval sheet offers a checkbox "Trust this site for 30 days."
- After **3 rejections** from one origin within an hour, the site is muted for 1 hour (no popups; extension badge only).

### 6.4 Payment queue (CH4)
- One FIFO queue per device. Only one payment is signed and in flight at a time.
- Enqueuing reserves the amount; settlement or failure releases it.
- Queue state is rebuilt on startup from receipts in `queued`, `signing` or `submitted` status (B8).

### 6.5 Signer

```ts
interface DeviceSigner {
  /** The only signing session a request ever gets; a second call for the same request throws SIGNING_FAILED. */
  forRequest(requestId: string, expiresAtLedger: number): SigningSession;
  hasSigned(requestId: string): boolean;
}
interface SigningSession {
  /** Shaped for the x402 client's authorizeEntry(entry, signer, validUntil) hook (spike R2.05); stricter expiry wins. */
  authorizeEntry(entryXdr: string, validUntilLedger?: number): Promise<string>;
}
```
- The digest is signed by the `KeyStore` (non-extractable WebCrypto Ed25519, spike V6) through the kit's `AuthDigestSigner`; the kit builds the auth payload.
- Expiry: `expiryLedger(closes, timeout)` = latest + ⌊min(timeout, 120 s) / slowest recent close interval⌋, so real time never exceeds the window (D10).
- Always the **device key**, with rule ids `[dev:<id>]`, through the kit's auth-entry signing with an Ed25519 external signer. There is no passkey payment path.
- Called **only after** `decide()` returned `auto` or the user approved (CH6).
- Each `PaymentRequest` is signed **at most once**. The signed payload is stored on the receipt and reused for any retry (CH7).

### 6.6 Key storage

| Surface | Device key storage |
|---|---|
| PWA | WebCrypto **Ed25519 non-extractable** `CryptoKey` in IndexedDB, wired into the kit through the kit's sign callback (B10, confirmed on testnet). The on-chain cap limits the damage if it's misused. |
| Extension | Same, in the extension's IndexedDB, used only by the background service worker |
| CLI (P1) | Ed25519 secret in the Mac's keychain (T32). Elsewhere, or with `PENNY_KEYCHAIN=off`, in `~/.config/penny/device.json`, `chmod 600`; env override `PENNY_DEVICE_SECRET` for agents |

The passkey always stays in the platform authenticator and is used **only by the PWA**. Penny stores its `credentialId` and the wallet `contractId`.

### 6.7 Pairing (CH1): one implementation, used by the extension and the CLI

```
Device (extension/CLI)                         PWA /approve (has the passkey)
──────────────────────                         ──────────────────────────────
generate device key (pk)
code = first 6 chars of base32(sha256(pk))  →  show to user on the device
open PWA /approve#pk=…&label=…&surface=…&cap=…&cb=…
                                               show label, surface, cap and the SAME 6-char code
                                               user checks the codes match → approves with passkey
                                               kit.addContextRule(dev:<id>, signer=pk, policies)
                                               send { contractId, ruleId } to cb
receive callback                          ←
verify ON-CHAIN that rule <ruleId> on <contractId> has signer pk and the cap   (never trust the callback alone)
store DeviceKey + WalletRecord
```

| Device | Callback (`cb`) |
|---|---|
| Extension | `chrome.runtime.sendMessage(extensionId, …)` from the PWA, allowed via `externally_connectable` matching the PWA origin |
| CLI | Loopback HTTP server on `127.0.0.1:<random port>` (the OAuth-for-CLI pattern) |
| CLI `--print` (headless, E20) | No callback: the CLI prints the URL and a terminal QR code; the PWA shows the `contractId` and the user pastes it into the CLI |

The matching code stops a malicious link from registering an attacker's key: the user only approves if the code on the device matches the code in the PWA. The PWA also refuses a link whose `cb` isn't an extension ID or a loopback URL, and a cap above the surface's default (T23); devices read the rule over RPC (`get_context_rule` by simulation).

`verifyPairing` accepts a callback only if the rule exists on `contractId`, is `CallContract(USDC SAC)`, has **exactly one** signer (`External`, our Ed25519 verifier, the exact device key bytes) and carries the spending-limit policy. A paired device also gives the limit it asked for: the policy must hold exactly that amount over one day (D45). A terminal that asked for approved sellers (`sellers=address~host,…` in the link) needs our policy instead, alone on the rule, with exactly that list, each seller's share of the limit, and nobody else allowed (D47, D48). A failed chain read is `NETWORK_ERROR`, never success. `pk` is base32 over the **raw** 32-byte key; the code is RFC 4648 base32, no padding.

### 6.8 Platform abstraction

```ts
interface Platform {
  store: Store;               // Dexie (browser) or file (CLI, P1)
  keyStore: KeyStore;         // WebCrypto or file
  logger: Logger;             // never keys, signatures or full auth entries
  now(): number;
  openUrl(url: string): void; // open the PWA for pairing
  exclusive?<T>(name: string, work: () => Promise<T>): Promise<T>; // one tab at a time (PWA: Web Locks, D39)
  fetch: typeof fetch;
}
```
Only the browser implementation is built until the CLI starts.

### 6.9 WalletService (wraps smart-account-kit; PWA only for admin)
`create(name)`, `connect()`, `balance(asset)`, `listDevices()`, `addDevice(pk, label, cap, period)`, `revokeDevice(id)`, `setCap(id, cap)` (not built, R8.04), `capUsage(id)`. Admin methods need the passkey, so they exist only in the PWA build. Other surfaces use read methods (`balance`, `capUsage`, `listDevices`).

`addBackupPasskey()` gives a second passkey its own `Default` rule and returns the recovery link's contents; `removeAccess(ruleId)` removes any rule except the passkey in use (D36). `Penny.access()` lists every rule on the wallet from the chain, without a passkey.

---

## 7. Data models

### 7.1 TypeScript (core)

```ts
type Network = 'stellar:testnet' | 'stellar:pubnet';
type Protocol = 'x402' | 'mpp';
type Surface = 'web' | 'extension' | 'cli';

// Money (CH5): bigint inside core; decimal string of base units at EVERY boundary
type Amount = bigint;              // USDC has 7 decimals on Stellar; never floats
type AmountStr = string;           // e.g. "500000" = 0.05 USDC; used in messages, storage, HTTP, files
declare function serializeAmount(a: Amount): AmountStr;
declare function parseAmount(s: AmountStr): Amount;   // rejects non-integers, negatives, > ceiling

interface Asset {
  code: string;                    // 'USDC'
  issuer: string;                  // G…
  contract: string;                // SAC C… (the identity we match on)
  decimals: number;                // 7
}

interface PaymentRequest {
  id: string;                      // uuid
  protocol: Protocol;
  network: Network;
  resourceUrl: string;             // final URL after redirects; stored WITHOUT query string (E18)
  origin: string;                  // scheme + host of the final URL (site key)
  displayDomain: string;           // host name of the final URL, punycode if internationalized (E13)
  description?: string;            // merchant text, shown as untrusted
  asset: Asset;
  amount: Amount;
  payTo: string;                   // G… or C…, never the user's wallet
  expiresAt?: number;              // ms epoch
  timeoutSeconds?: number;         // merchant's max timeout, used for signature expiry
  raw: unknown;                    // protocol-native requirement/challenge
  createdAt: number;
}

type DenyReason =
  | 'wrong_network' | 'unsupported_asset' | 'expired' | 'device_revoked'
  | 'insufficient_funds' | 'over_cap' | 'site_budget_exceeded' | 'site_muted';
type AskReason = 'untrusted_site' | 'over_autopay' | 'rate_limited' | 'price_changed'; // the last is no longer given (D50)

type Decision =
  | { kind: 'auto' }
  | { kind: 'ask'; reason: AskReason }
  | { kind: 'deny'; reason: DenyReason };

interface SignedPayment {
  requestId: string;
  authEntriesXdr: string[];        // signed Soroban auth entries (base64)
  retryHeaders: Record<string, string>; // exact headers encoded once at signing (x402: PAYMENT-SIGNATURE); retries resend them (D15)
  deviceId: string;
  signedAt: number;
  expiresAtLedger: number;
}

type ReceiptStatus =
  | 'queued' | 'signing' | 'submitted'        // in flight (persisted for B8)
  | 'settled'
  | 'paid_not_delivered'                      // E11
  | 'failed'                                  // with failureReason
  | 'unknown';                                // sent, no response; reconcile by tx hash or nonce (D32)

interface Receipt {
  id: string;                      // = PaymentRequest.id
  status: ReceiptStatus;
  protocol: Protocol;
  origin: string;
  displayDomain: string;
  resourcePath: string;            // path only, no query (E18)
  asset: Pick<Asset, 'code' | 'contract'>;
  amount: Amount;
  payTo: string;
  signed?: SignedPayment;          // kept until final status; reused for retries (CH7)
  txHash?: string;
  failureReason?: PennyErrorCode;
  deviceId: string;
  surface: Surface;
  createdAt: number;
  settledAt?: number;
}

interface WalletRecord {
  contractId: string;              // C… smart account
  credentialId?: string;           // passkey id; PWA only
  network: Network;
  label: string;
  createdAt: number;
}

interface DeviceKey {
  id: string;
  walletId?: string;               // C-address the rule belongs to; without it the device is never used (D31)
  contextRuleId: number;           // on-chain rule id
  publicKey: string;               // Ed25519
  surface: Surface;
  label: string;                   // "Chrome extension on MacBook"
  capPerPeriod: Amount;            // mirror of the on-chain policy
  periodSeconds: number;
  siteBudgetPerDay: Amount;        // default 1 USDC; on-chain if the P1 policy is installed
  revoked: boolean;
  createdAt: number;
}

interface CapUsage {               // read from chain, cached 15 s
  deviceId: string;
  spent: Amount;
  remaining: Amount;
  resetsAt?: number;
  estimated: boolean;              // true if computed from local receipts (B9)
  fetchedAt: number;
}

interface SiteRule {               // one simple flag instead of three modes (CH9/O3)
  origin: string;                  // primary key
  trusted: boolean;
  trustedUntil?: number;           // 30 days after the user ticks "trust" (E14)
  rejectCount: number;             // rolling, last hour
  mutedUntil?: number;             // set after 3 rejections (E15)
  lastAutoPayAt?: number;          // rate limit (E1)
  updatedAt: number;
}

interface Settings {
  autoPayLimit: Amount;            // default 0.10 USDC = 1_000_000n
  defaultSiteBudgetPerDay: Amount; // default 1 USDC = 10_000_000n
  network: Network;
}
```

### 7.2 Local storage schema (Dexie, per surface; CH9/O9)

| Table | Key | Indexes | Contents |
|---|---|---|---|
| `receipts` | `id` | `createdAt`, `origin`, `status` | Payment history **and** in-flight payments with their signed payload |
| `devices` | `id` | `surface` | Mirror of on-chain device rules, of every wallet used here (D31) |
| `kv` | `key` | | `wallet`, `settings`, `site:<origin>` entries |
| `keys` | `deviceId` | | Non-extractable `CryptoKey`; never leaves the surface |

All `Amount` fields are stored as `AmountStr`. "Clear history" deletes failed receipts and finished ones older than 24 hours (E18). Newer ones stay, because the site budget is counted from them (R9.55).

**Source of truth:** balance, device rules, caps and cap usage come **from the chain**. Receipts, site rules and settings are **local per surface**. No server database.

### 7.3 Merchant server (in memory)
- No MPP invoice store: offers are signed with `MPP_SECRET_KEY`, and a used credential fails on-chain because its nonce is spent (D38).
- `faucetClaims`: `walletAddress → lastClaimAt`; **2 USDC per claim**, one claim per 10 minutes per wallet (B13). Also checked against the faucet's own payments on-chain, which every server instance shares (D29). Only deployed Penny wallets are paid, and everyone together gets 30 claims an hour (D40); `/relay`'s 20 per minute works the same way.

---

## 8. Surface designs

### 8.1 PWA (`apps/web`, P0): the only place with the passkey
- **Routes:** `/onboard` (create or connect), `/` (balance, cap meters, recent payments), `/pay?url=` (payment link), `/approve` (pairing for other surfaces), `/devices` (list, revoke), `/history`, `/settings`.
- **Onboarding:** includes a short warning that losing every passkey means losing access, with "Add a backup passkey" offered (W6, P1; E16).
- **Access and recovery (D36):** Settings lists every passkey and device on the wallet, adds a backup passkey, shows its recovery link again, and removes any entry except the passkey in use. `/onboard` opens a recovery link.
- **`/pay?url=<encoded>`:** fetch the URL → 402 → core pipeline with the PWA approver → show the paid content returned by the merchant. Demo merchants return content directly in the paid response.
- **Error display (O7):** the full `PennyErrorCode` set is internal; the UI maps it to 5 messages: *Not enough money*, *Limit reached*, *This site can't be paid with Penny*, *Payment expired, try again*, *Something went wrong (details)*.

### 8.2 Extension (`apps/extension`, MV3 with WXT, P0)
| Part | Responsibility |
|---|---|
| **Background service worker** | Owns core, the device key and the store. Observes `webRequest.onHeadersReceived` for `main_frame` 402s on **GET only** (CH8). Runs decisions, the queue and signing. Reconciles in-flight receipts on startup (B8). |
| **Popup** | Balance, cap meter, recent payments, "Trust this site" toggle, "Open Penny" (PWA) |
| **Approval window** | `chrome.windows.create` of `approve.html` with the shared ApprovalSheet. One window per origin at a time (E15). |
| **Badge** | `!` when Penny couldn't pay this page; the popup says why. Counting paid items inside a page (E12) isn't built (R6.10) |
| **Pairing** | First run: generate key → open PWA `/approve` → receive the callback through `externally_connectable` → verify on-chain (§6.7) |

Manifest (T24, approved by the user): `storage`, `webRequest` (observe only), `declarativeNetRequestWithHostAccess`, `alarms`, `activeTab` (the popup reads the clicked tab's address); host access to the demo merchants, other sites granted per site (`optional_host_permissions`); `externally_connectable` for the PWA only; fixed `key` (ID `efghkpaamaajflddokelkoifbnekblel`); `"incognito": "not_allowed"` (E19).

**Top-level 402 retry:**
1. Detect a 402 on a `main_frame` **GET** (observe only).
2. Re-fetch the URL from the background with `fetch` (following redirects) to get the full 402, then parse.
3. Decide → approve if needed → enqueue → sign once.
4. Install a **`declarativeNetRequest` session rule** that adds the payment header(s) to requests for that exact URL, single-use (removed after the first match or after 30 s).
5. `chrome.tabs.reload(tabId)`. If the site refuses the payment and asks a different price, stop and say so (E10, D50).
How steps 4–5 meet core (T25): the worker runs `penny.fetch` with a "tab transport" as its `fetch`; the pipeline's one paid retry becomes the header rule + reload, and the tab's response decides the receipt. Confirmed 2026-12-22 (spike notes V5): header injection on reload works with our merchants. The user's Chrome run paid the article this way (`8c4fc7fd…c540`), so the planned `viewer.html` fallback wasn't needed and its empty page was removed (R9.42). Keep it in mind for merchants that vary responses by other headers.

Non-GET 402s (form posts, API calls) show: "This site needs in-page payments, which aren't supported yet."

### 8.3 CLI (`apps/cli`, P1)
- `stellar-pay login [--print] [--seller <url>]…`: generate a device key and pair through the PWA (§6.7). Default cap 1 USDC/day. `--seller` reads who that paid page asks to be paid; the chain then lets this terminal pay only those sellers, who share its limit (D47, D48). Standard x402 shops accept such a terminal.
- `stellar-pay pay <url> [--max 0.10] [--yes]`: runs the core pipeline (GET by default) with a TTY approver. `--yes` auto-approves up to `--max` (0.10 USDC if not given) and refuses above it; the on-chain cap still applies. Like every surface, it stops if a shop refuses the payment and asks a new price (D50). Content on stdout, messages on stderr; exit codes 0 done, 1 error, 2 usage, 3 refused, 4 paid but undelivered or unknown.
- Runs from source through `tsx`; state in 0600 files (D35), and the key in the Mac's keychain where there is one (T32).
- `stellar-pay balance | limits | history`.
- `stellar-pay shops [list] | add <address> | remove <address> | off`: the approved shops (D44). The approver refuses any other origin before the price check, so nothing is signed. No list means any site; an empty list means none.
- Installed as an executable named `stellar-pay`, so `stellar pay …` works too: the Stellar CLI runs any `stellar-<name>` program on PATH (checked with CLI 28.1.0, spike notes 2026-12-25).

### 8.4 P2 (not in the MVP repo): SDK and `window.stellarPay`
A `payFetch()` helper for apps and an injected provider for in-page payments. Deferred because they need cross-origin security work (E8, E15) and a messaging bridge. Kept in the roadmap.

### 8.5 Demo merchants (`apps/merchants`, Hono)
| Route | Protocol | Price | Content |
|---|---|---|---|
| `GET /article/:slug` | x402 (Penny's facilitator in merchants, D23) | 0.05 USDC | HTML article (auto-pays once the site is trusted) |
| `GET /ai/answer?q=` | MPP charge (pull, sponsored) | 0.02 USDC | JSON answer (a page for browsers), written in advance and labelled in every response |
| `GET /files/:id` | x402 | 0.25 USDC | File download (over the auto-pay limit, so it always asks) |
| `GET /drain` | none | none | Free page that explains the greedy-site demo and starts it |
| `GET /drain/:n` | x402 | 0.09 USDC | A paid page that opens the next one a second later. The rate limit makes Penny ask, and the site budget refuses page 12 from a fresh day. Ends at page 15 for any wallet |
| `POST /faucet` | none | none | Sends 2 test USDC to a deployed Penny wallet; limited per wallet and per hour (D40) |
| `POST /relay` | none | none | Fee sponsor for the kit's `{func, auth}` (D24): account-WASM deploys and calls only, each auth entry signed by its own address, 2 XLM fee ceiling, 20/min. After adding a terminal with approved sellers it also renews that terminal's storage for 90 days (D48) |
| `GET /facilitator/supported`, `POST /facilitator/verify`, `/settle` | x402 facilitator API | none | The same facilitator, open to any testnet shop: 20 settlements and 120 checks a minute, 1,000 XLM reserve (D34) |
| `POST /rpc` | none | none | Passes the live web app's reads to Stellar's RPC (D25); 300 calls a minute per visitor on the live site (D43) |
| `GET /health` | none | none | Checks RPC, facilitator, relayer, faucet balance and merchant trustlines (B12) |
| `GET /` | none | none | Index page with links, "Pay with Penny" payment links and QR codes |

Each merchant has its own testnet `payTo` G-address with a USDC trustline, created by `pnpm run setup`.

The facilitator, the faucet and `/relay` each pay from one account, which every copy of the server shares. An account has one transaction in flight at a time, so each server queues its own, and `chain-calls.ts` handles two servers using the same account number: a transaction that can never land is built again, one that still might land never is (D49).

---

## 9. Key sequences

### 9.1 Onboarding (PWA)
```
User → PWA: Create wallet
PWA → kit.createWallet(passkey)      → /relay → chain: deploy smart account (owner rule)
PWA → keyStore.generate()            → device pubkey
PWA → kit.addContextRule(dev:web, CallContract(USDC), signer=device, policies=[spending-limit 5/day (+ site-budget 1/day, P1)])
      (passkey signs)                → /relay → chain
PWA → POST /faucet {wallet}          → chain: 2 USDC to wallet
PWA → balance 2 USDC, cap 5/day, backup-passkey prompt
```

### 9.2 Extension pairing
```
Extension first run → generate key, show code "K7Q2XM" → open PWA /approve#pk=…&surface=extension&cap=5
PWA shows "Chrome extension · 5 USDC/day · code K7Q2XM" → user checks code → passkey → add rule dev:ext
PWA → extension (externally_connectable): { contractId, ruleId }
Extension → RPC: verify rule has signer pk → store → ready
```

### 9.3 x402 auto-pay on a trusted site (extension)
```
Tab → merchant: GET /article/x          ← 402 + x402 requirements
SW: onHeadersReceived(402, GET) → re-fetch → parse → validate → PaymentRequest(0.05)
SW: decide → auto (trusted, ≤ 0.10, budget ok, cap ok, balance ok, not rate-limited)
SW: enqueue (reserve 0.05) → persist receipt 'signing' → device signs (rule dev:ext) → persist signed payload
SW: DNR single-use rule: add payment header for URL → tabs.reload
Tab → merchant + payment → facilitator /verify,/settle → chain (__check_auth → verifier → spending-limit ✓)
Tab ← 200 article → SW: receipt 'settled' + txHash → release reservation → refresh cap usage
```

### 9.4 Proof that limits are on-chain (scripted, `scripts/integration.ts`)
1. Sign with a device key for more than its remaining cap and submit directly, skipping `decide()` → the transaction fails inside the spending-limit policy.
2. Revoke a device, then submit a payment signed by it → fails (no matching rule).
3. (P1) Pay one payee past its site budget → fails inside the site-budget policy.
The failing transaction hashes go in the README.

---

## 10. Error model

```ts
type PennyErrorCode =
  | 'NOT_402' | 'UNSUPPORTED_PROTOCOL' | 'NO_COMPATIBLE_OPTION' | 'UNSUPPORTED_METHOD' | 'INVALID_REQUEST'
  | 'WRONG_NETWORK' | 'UNSUPPORTED_ASSET' | 'EXPIRED' | 'SELF_PAYMENT'
  | 'DEVICE_REVOKED' | 'INSUFFICIENT_FUNDS' | 'OVER_CAP' | 'SITE_BUDGET_EXCEEDED' | 'SITE_MUTED'
  | 'USER_REJECTED' | 'PRICE_CHANGED'
  | 'SIGNING_FAILED' | 'SETTLEMENT_FAILED' | 'PAID_NOT_DELIVERED' | 'MERCHANT_REJECTED' | 'NETWORK_ERROR';

class PennyError extends Error { code: PennyErrorCode; requestId?: string; cause?: unknown }
```
- Core never throws untyped errors across a surface boundary.
- On-chain contract errors are decoded with the kit's `Error(Contract, #N)` decoding and mapped (spending-limit → `OVER_CAP`, missing rule → `DEVICE_REVOKED`, site-budget → `SITE_BUDGET_EXCEEDED`).
- Once signing has happened, every outcome is written to the receipt.
- The UI shows 5 user-facing messages (§8.1).

---

## 11. Security model

| Threat | Mitigation |
|---|---|
| A malicious site asks for a big payment | Over the auto-pay limit → ask; over the cap → deny; the chain caps the device key regardless |
| A site drains the cap with many small payments (E1) | Per-site daily budget (client; on-chain with the P1 policy) and a 10 s auto-pay rate limit per site |
| Compromised extension, PWA or CLI device key | Loss bounded by that device's cap per period; revoke from the PWA |
| Malicious pairing link registers an attacker's key | 6-character matching code shown on the device and in the PWA; on-chain verification after the callback |
| Double charge on retry (B11) | Sign once per request; retries resend the same payload; the auth nonce blocks a second settlement |
| Main passkey lost or stolen | A backup passkey with its own owner rule removes it (D36). A stolen backup is just as powerful, and the screen says so |
| A recovery link to someone else's wallet | Refused if its passkey created a wallet of its own; the screen says to use only links you saved. Left over: a real backup passkey put on an attacker's wallet |
| Strangers spend the facilitator's fees | Shared per-minute limits read from the chain, a reserve kept for our own shops, testnet only (D34) |
| A request that uses the `/relay` sponsor's own authority | Refused: every auth entry must be signed by its own address (R9.45) |
| The shared testnet RPC drops a call | The shops server repeats reads, and never signs again; an unknown result is never called failed (D42) |
| Horizon takes the connection and never answers | The payment goes on after 3 s, and the shop's check after 1 s, with the x402 library's default of 5 s a ledger (T34) |
| Two copies of the shops server use the fee account's next number at the same moment | Only one of their transactions can land. The other server sees on the chain that its own never will, and settles that payment again; the chain takes the buyer's signature once (D49) |
| Another site framing the wallet, or injected scripts | Security headers in `apps/web/vercel.json` (D41) |
| Replay of a signed auth entry | Soroban auth nonces plus short expiry (≤ 120 s) |
| Spoofed merchant text in the approval sheet | Show `displayDomain`, the full origin and `payTo`; merchant `description` styled as untrusted |
| Look-alike domains (E13) | Registrable domain shown prominently; punycode for internationalized names |
| Asset spoofing ("USDC" from a fake issuer) | Match on **SAC contract ID** only |
| Popup spam (E15) | One approval window per origin; mute after 3 rejections |
| History leaks browsing (E18) | Path only, no query strings; "Clear history"; extension disabled in incognito |
| Secrets in the repo | `.env` git-ignored; setup generates testnet keys; relay sponsor key only in `/relay`; gitleaks in CI |
| Unaudited kits | Testnet only; banner in the UI and the README |

---

## 12. Configuration (in `@penny/core`, validated with zod)

`@penny/core` (`config/schema.ts`) parses only the **public** keys below; the secrets (`RELAY_SPONSOR_SECRET`, `RELAYER_API_KEY`, `FACILITATOR_SECRET`, `FAUCET_SECRET`, `MERCHANT_*_SECRET`, `MPP_SECRET_KEY`) and `FACILITATOR_MAX_FEE_STROOPS` are parsed by `apps/merchants` alone, so no browser bundle can receive them. A unit test keeps the schema in step with `.env.example`.

```
NETWORK=stellar:testnet
RPC_URL=https://soroban-testnet.stellar.org
HORIZON_URL=https://horizon-testnet.stellar.org   # ledger times for @x402/stellar (T26); account history for the shops' limits (D29)
INDEXER_URL=https://testnet.mercurydata.app/rest/smart-account-indexer   # smart-account-kit's indexer: connect from a new browser (T27)
USDC_SAC=CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA
ACCOUNT_WASM_HASH=c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1
WEBAUTHN_VERIFIER=…          # from the kit's deployment docs; checked on-chain by setup
ED25519_VERIFIER=…
SPENDING_LIMIT_POLICY=…
SITE_BUDGET_POLICY=…         # P1, created and written by setup (D47)
RELAYER_URL=http://localhost:8787/relay
RELAY_SPONSOR_SECRET=…       # secret, merchants server only; pays /relay fees (D24)
RELAYER_API_KEY=             # OZ Channels; unused in the MVP (D24)
FACILITATOR_SECRET=…         # secret, merchants server only; pays x402 settle fees (D23)
FACILITATOR_MAX_FEE_STROOPS=5000000
MPP_SECRET_KEY=…             # secret, merchants server only; signs MPP offers (D38)
PWA_ORIGIN=http://localhost:5173
MERCHANTS_ORIGIN=http://localhost:8787
EXTENSION_ID=…               # fixed via the manifest "key" so externally_connectable works
FAUCET_SECRET=…              # secret
MERCHANT_*_SECRET=…          # secrets
```

---

## 13. Running it (target developer experience)

```
pnpm install
pnpm run setup      # works on an empty testnet: keys, friendbot, trustlines, faucet USDC, contract checks, TTLs, .env
pnpm demo       # health check, then merchants (:8787) + PWA (:5173) + extension build in apps/extension/.output/chrome-mv3
```
Judges: open `http://localhost:5173`, create a wallet, press "Get test funds", then use the merchant index page at `:8787`. Loading the extension unpacked is the second act. If `pnpm demo` reports an external service down, the README lists what still works.

---

## 14. Testing strategy (CH9/O6)

| Level | What | Tool |
|---|---|---|
| Unit | `decide()` (every row, boundaries at `==` and `+1`), amount parsing and serialization, adapters (recorded 402 fixtures for x402 v1/v2 and MPP), queue reservations, pairing code, receipt state transitions | Vitest |
| Testnet integration | `scripts/integration.ts`: create wallet, add device, pay x402, pay MPP, over-cap fails on-chain, revoke then fail, (P1) site budget fails on-chain. Prints transaction hashes for the README | Vitest runner or plain script, needs `.env` |
| Contract (P1) | Site-budget policy: limits, period rollover, multiple payees | `soroban-sdk` testutils, fuzzing |
| Manual | PWA onboarding and extension flows, checked against a written checklist before submitting | |

---

## 15. Decision log

The reasons behind every design and library choice now live in **`Decision.md`**: context, the choice, why, what was rejected, the trade-off and when to revisit. Pattern decisions keep their IDs (**D1–D48**); library choices are **T1–T29**. Add new decisions there, not here.

| ID | Decision (one line) |
|---|---|
| D1 | OZ smart account + spending-limit policy through the Smart Account Kit |
| D2 | One device key and context rule per surface |
| D3 | Both protocols reduce to signing a SEP-41 transfer auth entry |
| D4 | MPP charge only |
| D5 | PWA is the primary surface |
| D6 | No backend database |
| D7 | Extension pays page-load 402s with a single-use DNR rule + reload |
| D8 | `bigint` in core, decimal strings at boundaries |
| D9 | Match assets by SAC contract ID |
| D10 | Signature expiry in seconds (≤ 120 s), signed only after approval |
| D11 | Passkey only in the PWA; other surfaces pair |
| D12 | No passkey payment path; over cap = deny |
| D13 | Site rule = trusted flag with expiry, plus budget, rate limit, mute |
| D14 | One payment in flight per device, with reservations |
| D15 | Sign once per request; retries reuse the payload |
| D16 | Scope: PWA + extension P0, CLI P1, SDK P2; lean tooling |
| D17 | Setup rebuilds from an empty testnet |
| D18 | Per-site budget policy in Rust, gated on the spike |
| D19 | `ROADMAP.md` is the single progress record, updated on every contribution |
| D20 | Five repos: hub `PennyWallet/Penny` + four component submodules |
| D21 | Repos live in the PennyWallet GitHub organization |
| D22 | Ship x402 only; MPP charge moves to P1 (gate G1) |
| D23 | Our own x402 facilitator runs inside `apps/merchants` |
| D24 | `/relay` is our own fee sponsor, not an OZ Channels proxy |
| D25 | The demo is hosted on Vercel: two projects, the merchants server as one bundled function |
| D26 | Wallet handoff: a link or QR code carries a wallet's public birth facts to a new browser |
| D27 | Night ledger: dark theme, mint accent, bundled Space Grotesk and JetBrains Mono |
| D28 | MIT licence for every repo, plus a contributor path that skips the hub |
| D29 | The faucet and `/relay` limits read the chain, not a database |
| D30 | The component repos' CI runs inside the hub's workspace |
| D31 | Every device record names its wallet |
| D32 | A payment with no transaction hash is found by its signature's nonce |
| D33 | The faucet refills itself on the testnet DEX |
| D34 | Our facilitator is open to any testnet shop |
| D35 | The command line runs from source with a file store |
| D36 | A backup passkey has an owner rule of its own, plus a recovery link |
| D37 | Agents and developers come first |
| D38 | MPP charge through `mppx` and our facilitator |
| D39 | Site limits are claimed at signing time, and only the chain can say "not paid" |
| D40 | The faucet pays only real Penny wallets, 30 claims an hour in all |
| D41 | The wallet's security headers restrict scripts and framing, not which shops it can call |
| D42 | The shops server repeats dropped calls to the chain, and never reports an unknown result as failed |
| D43 | A request limit per visitor on `/relay` and `/rpc`, on the live site only |
| D44 | Approved shops are checked in the terminal's approver, and only a person can widen the list |
| D45 | A paired device checks its daily limit on-chain, not only that it has one |
| D46 | One Rust policy holds both the per-seller budget and the approved-seller list |
| D47 | A terminal asks for its approved sellers when it pairs, and accepts nothing less |
| D48 | A terminal with approved sellers carries our policy alone, so standard x402 shops take its payments |
| D49 | Shop servers that share a fee account try again when another one used its number first |
| D50 | Penny stops when a shop refuses a payment and asks a new price |

---

## 16. Hard questions (pre-mortem)

> Written before any code, to find the failures early. Each item says **why** it would break, **how we'd find out**, and **what to do**. Items tagged **[SPIKE]** must be tested on testnet on day 1. The resulting design changes are listed in §16.4. **All of them were applied to §1–§15 on 2026-12-21**; this section is kept as the reasoning behind them.

### 16.1 What would break?

Ordered by how likely and how damaging, worst first.

**B1. The x402 facilitator or MPP server won't settle a payment from a smart account. [SPIKE]**
- *Why:* most x402 and MPP code paths are written and tested with G-address payers. A facilitator may check the payer's balance through a classic trustline, expect a plain Ed25519 auth-entry signature, or refuse auth entries whose `__check_auth` calls other contracts (verifier, policy).
- *Find out:* day 1, pay one x402 and one MPP charge from a smart account through a device-key rule.
- *Mitigation:* fallback signer layout, where each device rule uses a `Delegated(G-address)` signer. If even that fails, the device key becomes a plain funded G-account holding a small float ("pocket money") topped up from the smart account. Limits then come from the float size, not a policy. That's weaker but honest, and must be stated in the README.

**B2. Simulated resource fees are too low once signatures are added. [SPIKE]**
- *Why:* the facilitator or server simulates the transaction to set resource limits. Smart-account auth runs the verifier and the spending-limit policy (extra CPU, extra storage reads and writes). If simulation runs before signatures exist, or doesn't include policy storage in the footprint, the real transaction fails with a resource or footprint error.
- *Find out:* the same spike; look at failed transactions in Stellar Lab.
- *Mitigation:* we don't control merchant-side simulation. If this breaks the facilitator, merchants run their own settlement (the OZ relayer plugin, which we configure), and we document it as a requirement for sellers.

**B3. The extension can't use the PWA's passkey.**
- *Why:* passkeys are bound to a relying-party ID (a domain). A passkey made on `localhost:5173` (or the hosted PWA domain) can't be asserted from `chrome-extension://<id>`. W2 ("reconnect with passkey on a new surface") fails for the extension, and so does the "over cap, approve with passkey" path in the extension.
- *Mitigation (simpler, too):* **the extension never touches the passkey.** It pairs with the PWA exactly like the CLI does: it generates its device key, opens the PWA `/approve` page, and the user approves there. All passkey actions happen only in the PWA. This removes code from the extension.

**B4. Testnet resets or state expires before judging.**
- *Why:* Stellar testnet is reset periodically, which wipes every contract, account and transaction hash. Separately, contract instance and policy storage have TTLs; data left alone long enough gets archived and needs restoring before use. Judging happens after Dec 29, possibly weeks later.
- *Find out:* check the published testnet reset schedule now.
- *Mitigation:* `pnpm run setup` must work from a **completely empty testnet**: create and fund everything and read the shared contract IDs (verifiers, policy) from config, with a clear error if they've moved. README transaction hashes are evidence, but the demo can't depend on them still existing. Extend TTLs for demo contracts in setup.

**B5. `bigint` breaks at serialization boundaries.**
- *Why:* `chrome.runtime.sendMessage` and `JSON.stringify` throw on `bigint`. The CLI's JSON store can't hold it. IndexedDB can store `bigint` values but not use them as index keys.
- *Mitigation:* in core, `Amount` is `bigint`, but every boundary (messages, storage, HTTP, CLI file) uses **decimal strings of base units**. One `serializeAmount` / `parseAmount` pair, unit-tested.

**B6. Merchants can't receive USDC.**
- *Why:* a G-address `payTo` needs a USDC **trustline** before a SAC transfer to it succeeds. Settlement fails with no clear error.
- *Mitigation:* `scripts/setup.ts` creates trustlines for every merchant and the faucet account and checks them on each `pnpm demo` start.

**B7. Signatures expire before submission.**
- *Why:* "60 ledgers ≈ 5 minutes" assumed 5-second ledgers. Protocol 28 made ledgers faster, so 60 ledgers may be much less. A user who leaves the approval sheet open, or a slow facilitator, will hit `expired`. x402 requirements also carry their own maximum timeout.
- *Mitigation:* compute expiry from **seconds** using the current average ledger close time from RPC. Use `min(merchant timeout, 120 s)`. **Sign only after the user approves**, never before showing the sheet.

**B8. The MV3 service worker dies mid-payment.**
- *Why:* Chrome stops idle extension service workers after about 30 s. An approval window left open, or a slow settlement, loses in-memory state, and the receipt stays `pending` forever.
- *Mitigation:* persist each in-flight payment to IndexedDB before signing. On worker startup, reconcile `pending` receipts by checking the transaction hash or marking them `unknown`.

**B9. The cap meter can't be built as designed. [SPIKE]**
- *Why:* `CapUsage` assumes the spending-limit policy exposes "spent so far / resets at" through a readable function. If it only enforces and doesn't expose state, L3 can't read it from the chain, and each surface only knows about its own receipts.
- *Mitigation:* if it can't be read, show "cap: 5 USDC/day" without a live meter and estimate usage from local receipts, labeled as an estimate.

**B10. Non-extractable WebCrypto keys don't fit the kit's signer interface. [SPIKE]**
- *Why:* the kit's Ed25519 external signer may expect raw key bytes or its own signing callback, not a WebCrypto `CryptoKey`.
- *Mitigation:* if the kit accepts a sign callback, wrap `crypto.subtle.sign`. If not, store the raw key in IndexedDB (extractable) for the hackathon and say so in the README. The on-chain cap is what limits the damage anyway.

**B11. Double payment on retry.**
- *Why:* a payment settles, but the paid response is lost (timeout, reload, worker killed). The obvious "retry" runs the pipeline again, **signs a new payment** and charges twice.
- *Mitigation:* a request's payment is signed **once** and stored. Retries resend the same signed payload. The auth nonce makes a second settlement fail, which is the outcome we want. Never re-sign automatically after a failure that happened after submission.

**B12. Shared testnet infrastructure is down on the day it matters.**
- *Why:* the OZ Channels relayer, the x402 facilitator, the Mercury indexer the kit uses by default, and public RPC are all shared, free-tier testnet services with rate limits.
- *Mitigation:* the README names each external dependency. `pnpm demo` starts with a health check that says which one is down. The kit's indexer is on only because connecting from a new browser needs it (T27); Horizon gives the x402 library ledger times, and a payment goes on without them after 3 s (T26, T34). The shops also read their own accounts' history there (D29).

**B13. The faucet runs dry.**
- *Why:* every judge and every rerun claims test USDC. Testnet USDC itself comes from a rate-limited faucet.
- *Mitigation:* claim 2 USDC, not 10; demo prices are cents. Setup funds the faucet account generously, a low faucet buys more with its own test XLM (D33), and the endpoint reports clearly when it's empty.

**B14. Judging risk: "a Soroban hackathon with zero Soroban code."**
- *Why:* D1 deliberately writes no contract. Judges scoring innovation and code quality may see glue code around other people's contracts.
- *Mitigation:* see C-ADD below. A small custom policy fixes a real gap (E1) and puts Rust in the repo.

### 16.2 What edge cases are we missing?

**Money and limits**
- **E1. Draining through many small payments.** A malicious or buggy site returns 0.09 USDC 402s in a loop. Each is under the auto-pay limit, so the device's whole daily cap goes to one site in seconds. *Need:* a per-site budget per period (client-side at minimum) and a rate limit (for example, at most 1 auto-payment per site per 10 s). On-chain enforcement would need a per-payee policy (see C-ADD).
- **E2. Insufficient balance.** `decide()` checks the cap but **not the balance**. The payment is signed, submitted and fails on-chain. *Need:* a `deny('insufficient_funds')` step, plus a "top up" call to action.
- **E3. Concurrent payments.** A page fires three paid requests at once. All three read the same `capRemaining`, all are signed, and the last fails on-chain. *Need:* a per-device payment queue in core: one payment in flight at a time, with pending amounts reserved against the cap.
- **E4. Payment crosses a cap reset.** Signed just before the period resets, settled after. Harmless on-chain, but the meter is wrong for one refresh. *Need:* refetch usage after each settlement.
- **E5. Invalid amounts.** Zero, negative, more than 7 decimals, absurdly large or non-numeric strings from a merchant. *Need:* strict parsing that rejects anything else with `INVALID_REQUEST`.
- **E6. `payTo` is the user's own wallet,** or a contract that can't receive. Reject self-payments; let other failures surface as settlement errors.

**Protocol and HTTP**
- **E7. Several payment options.** One 402 lists USDC on mainnet, USDC on testnet and an EVM option. Already handled by selection, but the "no compatible option" screen needs to say which networks and assets the merchant wanted.
- **E8. Non-GET requests.** A 402 on a POST (a form submission or an API call with a body). Reloading a tab can't replay a POST body. The extension's top-level flow must **only handle GET**; anything else goes through the provider/SDK path or shows "this site needs in-page payments."
- **E9. Redirects.** A 302 to a 402 on another origin. The site rule and approval sheet must use the **final** URL's origin and show it if it differs from the page the user clicked.
- **E10. The price changes between the parse and the retry.** The extension re-fetches the 402 in the background; the tab's request then gets a different challenge. The merchant rejects the payment. *Need:* never a second signature while the first one is valid. Penny stops and tells the user (D50; until 2026-12-30 it asked again at the new price).
- **E11. Paid but not delivered.** Settlement succeeded but the merchant returned 5xx or garbage. *Need:* a `paid_not_delivered` receipt state with the transaction hash and merchant contact, and no automatic retry that pays again (B11).
- **E12. 402 on subresources** (images, iframes, scripts, XHR). The extension ignores them in the MVP. The page breaks quietly. *Need:* at minimum, a badge on the extension icon: "this page wants payment for N items."

**Identity and trust**
- **E13. Site rule granularity.** `news.example.com` versus `example.com` versus `evil-example.com`. Key rules by **full origin** (we already do) and show the **registrable domain prominently** in the sheet. Show punycode for internationalized domains, to stop look-alike domains.
- **E14. "Ask once, then auto forever."** After one approval, every future page on that origin auto-pays with no end date. *Need:* expiry on auto-trust (for example 30 days) and the per-site budget from E1.
- **E15. Popup spam.** A site triggers 402s repeatedly, opening approval windows over and over. *Need:* one approval window per origin at a time, and after 3 rejections, offer "block this site."
- **E16. Lost devices and lost passkeys.** Revoking a device needs the passkey on another device. If the only passkey is lost (a hardware key, or a passkey that isn't synced), the funds are stuck: there's no recovery in the MVP. *Need:* say so in onboarding. W6 (second passkey) may need to move up to P1.
- **E17. Wrong network.** A wallet from a different testnet era (after a reset) or a mainnet merchant. Covered by `wrong_network`, but the sheet should explain it in plain words.

**Privacy and platform**
- **E18. History is browsing history.** Receipts list which articles you paid for. Store origin and path, **drop query strings** (they can contain tokens), and add "clear history."
- **E19. Incognito and multiple browser profiles.** Each gets its own extension storage, so it'd become a new device needing pairing. Decide: disable the extension in incognito for the MVP.
- **E20. Headless agents.** `stellar-pay login` assumes a browser on the same machine. Agents run on servers. *Need:* `login --print` shows the pairing URL (and a QR code in the terminal) to open on another device.

### 16.3 What is overengineered?

Honest cuts for an 8-day solo build. Two surfaces done well beat four done halfway; judges score *working product* first.

| # | Overengineered | Why it's too much | Cut to |
|---|---|---|---|
| O1 | **Four surfaces** (PWA, extension, SDK, CLI) | Each surface has its own pairing, storage, UI and failure modes. The SDK and `window.stellarPay` add a messaging bridge and cross-origin security work (E8, E15) | **P0: PWA + extension (top-level GET only). P1: CLI, only if day 6 is free. P2: SDK and provider.** |
| O2 | Passkey fallback for over-cap payments (PAY4) | A second signing path, a second approval UI, and it doesn't work in the extension (B3) | Over cap = deny with "raise your limit in the app." Remove PAY4. |
| O3 | Site rules with three modes, `perPaymentMax` and `defaultSiteMode` | Three settings people won't understand, and more branches in `decide()` | One flag per site: **trusted** (auto under the limit) or not (ask). "Block" is just "never trusted" plus closing the popup. |
| O4 | Turborepo | pnpm's `-r`/`--filter` already handles a few packages | Plain pnpm workspaces |
| O5 | Four packages (`core`, `sdk`, `ui`, `config`) | `config` is one file; `sdk` is cut (O1) | **`core` (with config inside) + `ui`** |
| O6 | Playwright end-to-end tests with a virtual authenticator | A day of setup for one flow; flaky against shared testnet | Unit tests for core plus one scripted testnet integration run whose output (transaction hashes) goes in the README |
| O7 | 15 error codes | Most produce the same screen | Keep the enum internally, but the UI maps errors to 5 messages |
| O8 | CLI pairing with "chain as rendezvous" and polling | Clever, but it's a third pairing implementation | Reuse the **same** `/approve` pairing as the extension (B3); one implementation, two callers |
| O9 | Dexie with 6 tables | Settings and site rules are tiny | Two tables (`receipts`, `devices`), plus a key-value table for settings, site rules and wallet |
| O10 | A `Platform` abstraction for 4 runtimes | Only needed once the CLI exists | Keep the interface, implement only the browser version until the CLI starts |

**Not overengineered (keep):** per-device context rules with an on-chain cap (it *is* the product's safety story); supporting both x402 and MPP (it's the differentiator); `bigint` amounts; asset matching by contract ID; a pure, tested `decide()`.

**C-ADD: one addition worth more than the cuts.** If the B1/B2 spike passes by the end of Dec 22, write **one small Rust policy contract**: a **per-payee budget per period** attached to device rules. It enforces E1 on-chain (a site can't drain the cap), answers B14 (real Soroban code, tested and fuzzed) and is small, maybe 150 lines. It replaces the P2 merchant allowlist (§5.4) as the contract we'd write.

### 16.4 Changes (all applied 2026-12-21)

See decisions D11–D18 in §15 for the resulting design. The "Affects" column uses section numbers from before the revision (for example, the signer moved from §6.4 to §6.5).

| ID | Change | Affects |
|---|---|---|
| CH1 | Extension and CLI pair through PWA `/approve`; passkey only in the PWA | §6.4, §8.2, §8.4, PRD W2, PAY4 |
| CH2 | Remove the passkey over-cap path; over cap = deny | §6.3 step 6, PRD PAY4, F4 |
| CH3 | Add `insufficient_funds` and `invalid_request` denials, a per-site budget and rate limit, and auto-trust expiry to `decide()` | §6.3, §7.1 `SiteRule` |
| CH4 | Per-device payment queue with reserved pending amounts | §6.1 |
| CH5 | Amounts as decimal strings at every boundary | §7, §8 |
| CH6 | Signature expiry in seconds from ledger close time; sign only after approval | §6.4, D10 |
| CH7 | Sign once per request; retries reuse the payload; `paid_not_delivered` state | §6.1, §7.1 `Receipt` |
| CH8 | Extension handles top-level **GET** 402s only | §8.2 |
| CH9 | Scope: PWA + extension P0; CLI P1; SDK and provider P2; no Turborepo; packages `core` + `ui` | §3, §4, §8, PRD §7.4 |
| CH10 | Setup works from an empty testnet; trustlines; TTL extension; health check; 2 USDC faucet | §8.5, §13 |
| CH11 | Optional per-payee budget policy in Rust (C-ADD) replacing the allowlist | §5.4 |
