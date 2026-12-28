# FLOW: how user data moves through Penny

> How data moves across APIs, auth and state. Diagrams are Mermaid (they render on GitHub and in most editors).
> Design detail: `ARCHITECTURE.md`. Rules: `Constraints.md`. Tasks: `ROADMAP.md`.
> **Roadmap rule:** every contribution (any commit, PR or agent turn that changes a file) must update `ROADMAP.md` in the same change: task status, evidence, new tasks, progress counts and one update-log line. See `ROADMAP.md` → "The roadmap rule". Changing a flow here also means a roadmap entry. If a flow here and the code disagree, fix one of them in the same change.

---

## 1. Trust zones and where data lives

```mermaid
flowchart LR
  subgraph DEVICE["User's device (trusted)"]
    AUTH["Platform authenticator<br/>passkey private key"]
    subgraph PWA["PWA (localhost:5173)"]
      PWADB[("IndexedDB<br/>receipts, devices, kv,<br/>web device key")]
    end
    subgraph EXT["Extension (chrome-extension://id)"]
      EXTDB[("IndexedDB<br/>receipts, devices, kv,<br/>extension device key")]
    end
    subgraph CLI["CLI (P1)"]
      CLIF[("~/.config/penny<br/>CLI device key")]
    end
  end

  subgraph OURS["Our dev server (semi-trusted)"]
    MER["apps/merchants :8787<br/>demo merchants, /faucet,<br/>/relay (fee sponsor, D24), /health"]
  end

  subgraph THIRD["Third parties (untrusted)"]
    SITE["Any 402 website"]
    FAC["x402 facilitator<br/>(in apps/merchants, D23)"]
    REL["/relay sponsor key (D24)"]
    RPC["Stellar RPC"]
  end

  subgraph CHAIN["Stellar testnet (source of truth for money)"]
    SA["Smart account<br/>owner rule + dev rules"]
    POL["One policy per device:<br/>spending limit, or approved sellers"]
    USDC["USDC SAC"]
  end

  AUTH -- "WebAuthn assertion" --> PWA
  PWA -- "pairing approval" --> EXT
  PWA -- "pairing approval" --> CLI
  PWA -- "admin tx, fee sponsored" --> MER --> REL --> CHAIN
  EXT -- "GET, then GET + payment header" --> SITE
  PWA -- "GET, then GET + payment header" --> SITE
  SITE -- "verify / settle" --> FAC --> CHAIN
  PWA & EXT & CLI -- "reads: balance, rules, cap usage" --> RPC --> CHAIN
```

**Rules that follow from the zones**
- Private keys never leave their box: the passkey stays in the authenticator; each device key stays in its own surface's storage.
- Only `apps/merchants` holds secrets (facilitator, fee-sponsor, faucet and merchant keys).
- Everything from a third party (402 bodies, headers, merchant text, RPC results) is validated with zod before use.

---

## 2. Authentication and authorization layers

| # | Who proves what | Mechanism | Grants | Where enforced |
|---|---|---|---|---|
| A1 | The user owns the wallet | **Passkey** (WebAuthn, secp256r1) → `owner` context rule | Add/remove device rules | On-chain (`__check_auth` → WebAuthn verifier) |
| A2 | A surface may pay | **Device key** (Ed25519) → `dev:<id>` rule on `CallContract(USDC SAC)` | `transfer` up to the cap per period | On-chain (Ed25519 verifier + spending-limit policy) |
| A3 | A device key belongs to this user | **Pairing**: matching 6-char code, passkey approval, on-chain verification | A new `dev:<id>` rule | User's eyes (code) + chain (rule exists with that key) |
| A4 | The PWA may talk to the extension | `externally_connectable` limited to the PWA origin | Delivering `{contractId, ruleId}` after pairing | Browser |
| A5 | The CLI's callback is local | Loopback server on `127.0.0.1:<random port>` | Delivering `{contractId, ruleId}` | OS; still verified on-chain |
| A6 | Our server pays account-operation fees | `RELAY_SPONSOR_SECRET`, only inside `/relay` (D24) | Sponsored fees | Stellar testnet |
| A7 | A payment is for this request only | Auth entry binds asset, amount, payee and network; nonce; expiry ≤ 120 s | One settlement | On-chain |
| A8 | The user agreed to this payment | `decide()` → `auto` (trusted site, under limits) or explicit approval in the sheet | Signing with the device key | Client (defense in depth; A2 is the hard limit) |

There are **no user accounts, passwords, sessions or cookies of our own**. Identity = the smart-account address. Authorization = what the chain will accept.

---

## 3. Flows

### 3.1 Onboarding (PWA)

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant W as PWA
  participant A as Authenticator
  participant M as merchants /relay
  participant R as /relay sponsor (D24)
  participant C as Stellar testnet
  participant F as merchants /faucet

  U->>W: Create wallet
  W->>A: WebAuthn create, rpId is the PWA domain
  A-->>W: credentialId + public key
  W->>M: deploy smart account {func, auth}
  M->>R: sponsor becomes the tx source
  R->>C: submit (sponsor pays fee)
  C-->>W: contractId (C-address)
  W->>W: generate web device key (stored in IndexedDB)
  W->>A: WebAuthn assert (owner rule)
  W->>M: add rule dev:web (signer = device key, spending-limit 5 USDC/day)
  M->>R: forward
  R->>C: submit
  W->>F: POST {wallet}
  F->>C: is this a deployed Penny wallet? under 30 claims this hour? (D40)
  opt faucet holds less than 4 USDC (D33)
    F->>C: buy 100 test USDC with its own test XLM
  end
  F->>C: transfer 2 USDC to wallet
  W-->>U: balance 2 USDC, cap 5/day, backup-passkey warning
```

**Coming from a pay link (R9.25):** `/pay?url=` without a wallet opens `/onboard?pay=<url>`. At the end, one tap funds the wallet and returns to `/pay?url=`. The link stays in this app's own address and is checked again by `/pay`.

**Data created:** `WalletRecord` (contractId, credentialId), `DeviceKey` (web), the device private key. **Data sent out:** public keys and the contract address only.

**Connecting from another browser with a link (R5.14, D26):** in the first browser, Settings makes `<pwa>/onboard#handoff=<code>` (and a QR code) from the kit's record of the wallet's creation: public facts only. The new browser stores it as an unapproved claim; the kit verifies the creation transaction on-chain, the deployer and salt, the code, the passkey as the live primary signer, and a fresh passkey assertion; only then does Penny save a `WalletRecord`. A failed check removes the claim. **Sent out:** nothing beyond the usual RPC/Horizon reads; the fragment never reaches a server.

**Connecting from another browser through the indexer (T27):** "Connect with your passkey" asserts the passkey, and the kit derives the wallet's address from the credential ID. It asks the kit indexer for that address's deploy record (its "birth claim"), checks the contract's code on-chain, and only then connects; Penny saves a new `WalletRecord`. This browser then adds its own device key as in steps 8–12. **Sent out:** the credential ID to the indexer, and the contract address to RPC.

### 3.2 Pairing the extension (same flow for the CLI)

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant E as Extension (background)
  participant W as PWA /approve
  participant A as Authenticator
  participant C as Stellar testnet

  E->>E: generate device key pk and 6-char code from its hash
  E-->>U: show code K7Q2XM
  E->>W: open /approve with pk, label, surface, cap in URL fragment
  W-->>U: show "Chrome extension, 5 USDC/day, code K7Q2XM"
  U->>W: codes match, approve
  W->>A: WebAuthn assert (owner rule)
  W->>C: add rule dev:ext with signer pk (via /relay)
  W->>E: externally_connectable message {contractId, ruleId}
  E->>C: read rule ruleId on contractId, and its daily limit
  C-->>E: signer = pk, limit = the cap asked for
  E->>E: store WalletRecord + DeviceKey
  E-->>U: ready
```

The pairing URL carries only a **public** key, in the URL **fragment** (never sent to a server). The callback is never trusted on its own: step 10 checks the key and the daily limit on the chain (D45), or for a terminal that asked for approved sellers, the exact list and each one's share (D47, D48). The PWA only sends the callback to an extension ID or a loopback URL on this machine, refuses caps above the surface's default, and re-reads the link if the fragment changes (T23).

**Approved sellers (terminal, D47):** `login --seller <paid page>` fetches the page, without paying, and takes the address from its price. The link then also carries `sellers=address~host,…`. The passkey puts the addresses on-chain as the only policy on the device's rule, each with an equal share of the daily limit (D48). `/relay` then renews that device's storage for 90 days, so its payments stay under standard shops' fee ceiling. The host names stay local, as labels in the web app and the terminal.

CLI differences: the callback is a loopback HTTP server that answers only the web app's origin; with `--print`, the user copies the wallet address and rule number from the PWA into the terminal. The key is in the Mac's keychain, or in a 0600 file where there is none (T32), and a program running as the user can read it, unlike a browser's non-extractable key (D35).

### 3.3 Paying a page-load 402 with x402 (extension)

```mermaid
sequenceDiagram
  autonumber
  participant T as Browser tab
  participant E as Extension (background)
  participant S as Merchant site
  participant X as x402 facilitator
  participant C as Stellar testnet

  T->>S: GET /article/x
  S-->>T: 402 + payment requirements
  E->>E: onHeadersReceived sees main_frame GET 402
  E->>S: GET /article/x again (background, follow redirects)
  S-->>E: 402 + requirements
  E->>E: parse, validate, build PaymentRequest
  E->>C: read balance and cap usage (cached 15 s)
  E->>E: decide() → auto, or open approval window and wait
  E->>E: enqueue, reserve amount, check the site's limits again, save receipt as signing
  E->>E: device key signs auth entry once, save signed payload
  E->>E: add single-use DNR rule with payment header for this URL
  E->>T: reload
  T->>S: GET /article/x + payment header
  S->>X: verify and settle
  X->>C: submit transfer (facilitator pays fee)
  C->>C: check_auth → verifier → spending-limit policy
  C-->>X: ok, tx hash
  S-->>T: 200 article + settlement header
  T-->>E: webRequest: the tab's status and PAYMENT-RESPONSE (tab transport, T25); rule removed
  E->>E: receipt settled + txHash, release reservation, refresh cap usage
```

**Failure branches**
- Step 14 returns a 402 with a different price → receipt `unknown` with reason `PRICE_CHANGED` → ask again with the new price (never re-sign silently). The terminal with `--yes` has nobody to ask, so it stops there and exits with 4 (R9.86).
- Any other refusal after sending → receipt `unknown` with the reason: the site still holds a payment it could use, so the chain decides (D39).
- The URL redirected to another site → the caller's own headers are not sent there (D39).
- Settlement succeeds but the site returns 5xx → receipt `paid_not_delivered`.
- No response after sending → receipt `unknown` → reconcile by transaction hash, or by the signature's nonce when there is none (D32); any retry resends the **same** signed payload.
- The policy rejects (over cap) → map to `OVER_CAP`; the money didn't move.

### 3.4 Paying an MPP charge (PWA payment link)

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant W as PWA /pay?url=
  participant S as MPP merchant
  participant C as Stellar testnet

  U->>W: open payment link
  W->>S: GET /ai/answer?q=...
  S-->>W: 402 + WWW-Authenticate Payment challenge
  W->>W: parse, validate, decide() → ask
  W-->>U: approval sheet (domain, payee, 0.02 USDC, cap left)
  U->>W: approve
  W->>W: queue, reserve, save receipt, device key signs auth entries once
  W->>S: GET again + Authorization Payment credential
  S->>C: rebuild tx with server as fee source, submit
  C-->>S: ok, tx hash
  S-->>W: 200 answer + Payment-Receipt
  W->>W: receipt settled, release reservation
  W-->>U: show answer + "Paid 0.02 USDC"
```

The shop hands the transaction to its facilitator, which checks and settles it as for x402 (D38). A refused payment gets a new 402. If another shop server used the fee account's number first, that transaction can never land, and the facilitator settles the payment again before it answers (D49). If the transaction was sent but its result isn't known, the shop answers 502 and Penny keeps the receipt as `unknown` until the chain answers.

**Backup passkey and recovery (R8.03, D36):** Settings makes a second passkey, then the current passkey signs a new rule holding only that one. Penny reads the rule back and shows a recovery link: the handoff facts plus the rule number and a hash. **Data created:** the backup's public record in the kit's storage. In an empty browser the link opens `/onboard`; Penny refuses it if its passkey created another wallet, the kit checks the wallet's creation and the live rule, and the backup passkey confirms. From there Settings can remove the lost passkey and any device. **Sent out:** public keys and rule changes, on-chain. The link never reaches a server.

### 3.5 Revoking a device

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant W as PWA /devices
  participant A as Authenticator
  participant C as Stellar testnet
  participant E as Extension

  U->>W: Revoke "Chrome extension"
  W->>A: WebAuthn assert (owner rule)
  W->>C: remove rule dev:ext (via /relay)
  Note over C: from now on, any auth entry signed by the extension key fails
  E->>C: next payment
  C-->>E: rule missing
  E->>E: mark DeviceKey revoked, deny with DEVICE_REVOKED
  E-->>U: "This device was disconnected"
```

How the device knows (R7.01, `wallet/revocation.ts`): the next payment fails in simulation with `Error(Auth, InvalidAction)`. An **over-cap** payment fails with exactly the same error, so the device then reads its own rule (`get_context_rule`). Only if the rule is gone does it mark itself revoked and report `DEVICE_REVOKED`. If the rule is still there, or the chain can't be read, the original error stands. No transaction is ever submitted, so nothing is paid either way.

---

## 4. State

### 4.1 Payment decision (`decide()`)

```mermaid
flowchart TD
  R[PaymentRequest] --> N{network ok?}
  N -- no --> D1[deny wrong_network]
  N -- yes --> AS{asset = USDC SAC?}
  AS -- no --> D2[deny unsupported_asset]
  AS -- yes --> EX{expired?}
  EX -- yes --> D3[deny expired]
  EX -- no --> RV{device revoked?}
  RV -- yes --> D4[deny device_revoked]
  RV -- no --> BAL{"amount over balance minus reserved?"}
  BAL -- yes --> D5[deny insufficient_funds]
  BAL -- no --> CAP{"amount over cap left minus reserved?"}
  CAP -- yes --> D6[deny over_cap]
  CAP -- no --> SB{over site budget today?}
  SB -- yes --> D7[deny site_budget_exceeded]
  SB -- no --> MU{site muted?}
  MU -- yes --> D8[deny site_muted]
  MU -- no --> TR{site trusted and not expired?}
  TR -- no --> A1[ask untrusted_site]
  TR -- yes --> AP{"amount over auto-pay limit?"}
  AP -- yes --> A2[ask over_autopay]
  AP -- no --> RL{"auto-paid this site within 10 s?"}
  RL -- yes --> A3[ask rate_limited]
  RL -- no --> OK[auto]
```

### 4.2 Receipt lifecycle

```mermaid
stateDiagram-v2
  [*] --> queued: approved or auto
  queued --> signing: first in device queue
  signing --> submitted: signed payload saved, request sent
  signing --> failed: signing error
  submitted --> settled: 2xx + tx hash
  submitted --> paid_not_delivered: settled but merchant error
  submitted --> unknown: no response, or the site refused it
  unknown --> settled: tx hash or nonce found on-chain
  unknown --> failed: not found after expiry
  settled --> [*]
  paid_not_delivered --> [*]
  failed --> [*]
```

- Receipts are written **before** signing, so an extension restart can recover them (on startup, anything in `queued`, `signing`, `submitted` or `unknown` is reconciled, in the web app only when no other Penny tab is open; recent `unknown` ones are looked up again while the app runs).
- When a new version of the web app arrives, an open page reloads itself only if nobody has touched it and it isn't `/pay`, which can pay without a tap: a reload there could pay twice. A touched page offers a Reload button instead; `/pay` shows nothing (R9.70).
- The signed payload is kept on the receipt until a final state, and reused for any retry.

### 4.3 Site trust lifecycle

```mermaid
stateDiagram-v2
  [*] --> untrusted: first 402 from origin
  untrusted --> trusted: user ticks "Trust for 30 days"
  trusted --> untrusted: 30 days pass, or user removes trust
  untrusted --> muted: 3 rejections within 1 hour
  muted --> untrusted: 1 hour passes
```

---

## 5. API catalog

### 5.1 Calls Penny makes

| From | To | Method / API | Sends | Receives | Auth |
|---|---|---|---|---|---|
| PWA, extension, CLI | Any 402 site | `GET <url>` | Nothing personal (plus the site's own cookies in the browser) | 402 requirements or content | None |
| PWA, extension, CLI | Any 402 site | `GET <url>` + x402 payment header or `Authorization: Payment` | Signed auth entry (wallet address, amount, payee) | Content + settlement / receipt header | A7 |
| PWA, extension, CLI | Stellar RPC | JSON-RPC: `getLedgerEntries`, `simulateTransaction`, `getLatestLedger`, `getTransaction` | Contract address, rule IDs, tx hashes | Balance, rules, cap usage, ledger times | None |
| PWA | merchants `/relay` | `POST {func, auth}` (`{xdr}`, unsigned and sponsor-authorized entries refused) | Signed admin operations (deploy, add/remove rule) | Tx hash | A1 inside the payload |
| PWA | merchants paid routes (`/article/*`, `/files/*`, `/drain/*`, `/ai/*`), from `/pay?url=` | `GET`, then `GET` + `PAYMENT-SIGNATURE` or `Authorization` (CORS: the PWA origin only; exposes `PAYMENT-REQUIRED`, `PAYMENT-RESPONSE`, `WWW-Authenticate`, `Payment-Receipt`, `Content-Disposition`) | One signed auth entry | 402 + price; then the content + settlement receipt | x402 or MPP (our facilitator verifies and settles) |
| Live web app | merchants `/rpc` (D25) | One JSON-RPC call from an allowlist of methods | What it would send to Stellar RPC | Stellar's answer | None; 300 calls a minute per visitor (D43) |
| PWA | merchants `/faucet` | `POST {wallet}` (CORS: the PWA origin only) | Wallet address (C-address) | Tx hash; or 429 `rate_limited` / `faucet_busy` + `Retry-After`, 403 `unknown_wallet`, 503 `faucet_empty` + the faucet's public address, 400, 502 | Rate limit only (1 claim / 10 min / wallet, in memory and from the faucet's on-chain history, D29; 30 claims an hour in all, deployed Penny wallets only, D40) |
| PWA → extension | Extension | `chrome.runtime.sendMessage(extId, …)` | `{contractId, ruleId}` | Ack | A4 |
| PWA → CLI | Loopback | `POST http://127.0.0.1:<port>/callback` | `{contractId, ruleId}` | Ack | A5 |
| `demo` script | merchants `/health` | `GET` | Nothing | `{ok, checks: {rpc, facilitator, faucet, trustlines, relayer}}`, each `ok`/`fail`/`skipped` with a named reason and public addresses only; 200 or 503 | None |

### 5.2 Calls our merchant server makes

| From | To | Sends | Secret used |
|---|---|---|---|
| `/relay` | Stellar testnet RPC | `{func, auth}` from the PWA, sponsor as source | `RELAY_SPONSOR_SECRET` |
| x402 routes | in-process x402 facilitator (`verify`, `settle`, D23) | The payer's signed payload | Facilitator fee key (`FACILITATOR_SECRET`) |
| `/facilitator/*` (D34) | the same facilitator | Another shop's payment and requirements; the shop sees our answer, we see its address, the payer, the amount and the time | `FACILITATOR_SECRET` |
| MPP route (`/ai/answer`, D38) | the same in-process facilitator | The payer's signed transaction | Facilitator fee key (`FACILITATOR_SECRET`); `MPP_SECRET_KEY` signs our offers |
| `/faucet` | Stellar RPC | USDC transfer to the wallet | `FAUCET_SECRET` |

---

## 6. Data inventory

| Data | Created by | Stored where | Leaves the device? | Lifetime |
|---|---|---|---|---|
| Passkey private key | Authenticator | Authenticator (may sync via the user's platform) | Never | Until the user deletes it |
| Device private key | Each surface | That surface's IndexedDB (or CLI file) | Never | Until revoked / cleared |
| Wallet address, credential ID | Onboarding | IndexedDB `kv` | Address: yes (it's public on-chain) | Permanent |
| Device list, caps | Chain (mirrored) | IndexedDB `devices` | Already public on-chain | Refreshed from chain |
| Payment receipts | Pipeline | IndexedDB `receipts` (origin + path, **no query string**) | No (tx hashes are public on-chain) | Until "Clear history", and at least 24 hours (the site budget is counted from them) |
| Signed payload | Signer | On the receipt until final state | Only to the merchant being paid | Deleted at final state |
| Approved sellers and their shares (terminal, D47, D48) | User, with the passkey | Chain: our policy on the device's rule. Copies with names: `state.json`, and Dexie in the web app that approved it | The chain is the source | Until the device is revoked |
| Approved shops (terminal, D44) | User | `state.json` in the CLI's folder | No | Until changed |
| Site rules, settings | User | IndexedDB `kv` | No | Until changed |
| Balance, cap usage | Chain | Memory cache (15 s) | n/a | 15 s |

**Public by nature:** anything on-chain (wallet address, device public keys, every payment's amount and payee). The README must say so: payments on Stellar are public, so Penny is not a privacy tool.

---

## 7. What each third party learns

| Party | Learns |
|---|---|
| A merchant you pay | Your wallet address, amount, time; your IP and its own cookies (normal web) |
| A merchant you **don't** pay | That someone hit their 402 (as with any page view) |
| x402 facilitator | The payer address, payee and amount for x402 payments |
| Stellar RPC provider | Which contract you read, from your IP (on the hosted demo, the shops server's `/rpc` relays these, so Vercel sees them too, D25) |
| Horizon testnet (T26) | That someone is building an x402 payment (recent-ledger read), from your IP |
| Horizon testnet, kit history (D26) | Which wallet creation transaction you check, when connecting with a link to an older wallet |
| Kit indexer, Mercury (T27) | When you connect from a new browser: your passkey's credential ID and the wallet it deployed, from your IP |
| Our merchant server (`/relay`, `/faucet`) | Your wallet address and admin operations (deploy, add/remove device) |
| Anyone reading the chain | Every payment's amount, payee and time from your wallet |
