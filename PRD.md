# PRD: Penny, one wallet for the paid web

> Working name: **Penny**. Built for Stellar Hacks: Full Orbit. The deadline is **2027-01-01 18:00 UTC+1** (the organizers extended it from 2026-12-29 21:00).
> Companion docs: `ARCHITECTURE.md` (full design) and `ARCHITECTURE_ESSENTIALS.md` (short reference for agents). Task list and status: **`ROADMAP.md`**.
> **Roadmap rule:** every contribution (any commit, PR or agent turn that changes a file) must update `ROADMAP.md` in the same change: task status, evidence, new tasks, progress counts and one update-log line. See `ROADMAP.md` → "The roadmap rule".
> Revised 2026-12-21 to apply the hard-questions review in §14.

---

## 1. Summary

More and more of the web is answering requests with **HTTP 402 Payment Required**. These are paid articles, paid APIs, AI endpoints and downloads, and they use two open protocols that went live on Stellar in 2026: **x402** and **MPP** (Machine Payments Protocol). Today, paying those requests mostly happens in code or a terminal. An ordinary person in a browser or on a phone has no simple, safe way to say "yes, pay 5 cents."

**Penny is a wallet for paying 402 requests, built first for developers whose scripts and AI agents do the paying** (D37): each agent gets a key and a daily budget it can't exceed, because the chain enforces it. One payment core, used in these places:

| Surface | Priority | For | Role |
|---|---|---|---|
| Web app (PWA) | **P0** | Everyone. No install, works on phones. | Main demo surface. Holds the passkey. Onboarding, payment links, dashboard, device management. |
| Browser extension | **P0** | People who browse a lot | Detects 402 pages and pays in one tap, or automatically on trusted sites |
| CLI (`stellar-pay`) | P1 | Developers and AI agents | Pays 402 endpoints from scripts and the terminal |
| JavaScript SDK and in-page provider | P2 | App and website developers | Pay-per-use inside apps (roadmap) |

All surfaces share **one smart account** owned by a passkey. Each surface gets its own payment key with **its own daily cap, enforced on-chain**.

## 2. Problem

1. **Micropayments have no buyer-side UX.** Sellers can put up a paywall with x402 or MPP in an afternoon. Buyers need a developer setup, a wallet that signs Soroban auth entries, and an understanding of the protocols.
2. **Subscriptions and cards shut people out.** Many people don't have an international card, or only want one article or ten AI requests, not $20 a month.
3. **Automatic payments are scary.** Letting software spend money without asking is only acceptable if there's a hard ceiling the software *cannot* go past, and a single site can't drain it.
4. **Two protocols, no common client.** x402 and MPP format payment requests differently. Nothing handles both for an end user.

## 3. Vision and long-term bet

Penny becomes the **micropayment layer of the web**, for both people and agents. As more sellers adopt x402 and MPP, every site that returns 402 becomes somewhere you can spend with Penny. Long-term growth paths, none of which are in hackathon scope:

- Cash in and out through Stellar anchors (SEP-24) in local currencies
- More assets: EURC, USDT0, PYUSD, and deposits from any chain through CCTP
- Streaming payments (MPP sessions) for pay-per-token AI and pay-per-second media
- The SDK and in-page provider, plus a merchant directory, to solve "where can I spend it"
- Household and team accounts where one passkey owner gives each member or agent its own capped key

## 4. Users

| Persona | Need | What Penny gives them |
|---|---|---|
| **Reader Ada**: reads paid articles, doesn't want 6 subscriptions | Pay per article without signing up anywhere | One tap to pay; small amounts paid automatically on sites she trusts |
| **AI user Bayo**: uses AI tools now and then, has no international card | Pay per use in dollars | A dollar balance, a passkey instead of a seed phrase, no fees to pay |
| **Agent operator Dami**: runs scripts and agents that call paid APIs | Let a bot pay, but never more than $X a day | A CLI key with its own on-chain daily cap, revocable from the web app (P1) |
| **Developer Chen**: builds an app with paid features | Accept micropayments without building a wallet | Demo merchant code to copy now; the SDK later (P2) |
| **Merchant Eli**: publishes content or APIs | Buyers who can actually pay | A growing base of wallets that pay 402s natively |

**Primary persona: Dami, then Chen and Eli** (changed 2026-12-23 by the user, D37). They have the problem today and can pay for a solution. Ada and Bayo stay supported by the web app and extension, and matter more once there are shops for them. *(Until 2026-12-23 the primary persona was Ada and Bayo.)*

## 5. Goals and non-goals

### Goals (hackathon)
- G1. A new user can create a wallet with a passkey and make a first 402 payment in **under 60 seconds**, with no seed phrase and no fees to pay.
- G2. Pay **both x402 and MPP (charge)** requests from the same wallet. *(MVP ships x402; MPP charge moved to P1 at gate G1 on 2026-12-21, D22: the released `@stellar/mpp` can't pay from a smart account yet. Built on 2026-12-25 without it, D38.)*
- G3. **Spending limits enforced on-chain**: even a compromised client can't spend past the daily cap. Shown with failing transactions in the README.
- G4. **Two surfaces done well**: web app and extension, from one shared core.
- G5. Judges can clone it, run `pnpm run setup && pnpm demo` on an empty testnet, and see real testnet transactions.

### Non-goals (hackathon)
- Mainnet and real money (testnet only; the smart-account kits are unaudited)
- Fiat on/off-ramps, KYC
- MPP **session** (streaming) mode
- Real prices or revenue: `docs/costs-and-pricing.md` has measured costs and untested pricing ideas
- The SDK and in-page provider (P2), in-page or non-GET payments in the extension
- iOS/Android native apps (the PWA covers mobile)
- Syncing site settings and history across surfaces
- Publishing to the Chrome Web Store (judges load the extension unpacked)

## 6. Core concepts (product language)

- **Wallet**: the user's Stellar smart account (a C-address). It holds USDC.
- **Passkey**: the owner key. **Lives only in the web app.** Needed to create the wallet, connect other surfaces, revoke them and change limits.
- **Device key**: a key per surface (this browser, the extension, the CLI). It can only pay, and only within its on-chain **daily cap**.
- **Pairing**: how the extension or CLI gets a device key. It opens the web app, both show the same 6-character code, and the user approves with the passkey.
- **Daily cap**: the most a device key can spend per day. Enforced on-chain. Default 5 USDC (web, extension), 1 USDC (CLI).
- **Auto-pay limit**: payments at or below this amount (default 0.10 USDC) go through without a prompt, on trusted sites only.
- **Trusted site**: a site the user ticked "Trust for 30 days" on. Untrusted sites always ask.
- **Site budget**: the most one site can take per day (default 1 USDC). Client-side in the MVP; on-chain if the P1 contract ships.
- **Receipt**: a record of a payment with its on-chain transaction hash.

## 7. Functional requirements

Priorities: **P0** must ship by Dec 29. **P1** should ship. **P2** is roadmap only.

### 7.1 Onboarding and wallet (web app)
| ID | Requirement | Pri |
|---|---|---|
| W1 | Create a smart-account wallet with a passkey, with deployment fees sponsored | P0 |
| W2 | Reconnect an existing wallet with its passkey in the web app on another device | P0 |
| W3 | Show the USDC balance and the wallet address (with a QR code) | P0 |
| W4 | "Get test funds": the testnet faucet sends 2 demo USDC (rate-limited) | P0 |
| W5 | Onboarding warns that losing every passkey means losing access | P0 |
| W6 | Add a backup passkey | P1 |
| W7 | Send USDC to an address manually | P2 |

### 7.2 Device keys, pairing and limits
| ID | Requirement | Pri |
|---|---|---|
| L1 | The web app creates its own device key at onboarding with a 5 USDC/day on-chain cap | P0 |
| L2 | **Pairing:** the extension (and CLI) generate a device key, open the web app's approve page, both show the same 6-character code, the user approves with the passkey, and the device verifies its key on-chain | P0 |
| L3 | Show each device's cap, how much is used and when it resets (labeled "estimated" if the chain doesn't expose usage) | P0 |
| L4 | Revoke a device from the web app (passkey). Its payments fail on-chain immediately. | P0 |
| L5 | Change a device's daily cap (passkey) | P1 |
| L6 | Auto-pay limit (default 0.10 USDC), editable per surface | P0 |
| L7 | Per-site daily budget (default 1 USDC) and a rate limit of one automatic payment per site every 10 s, enforced in the client | P0 |
| L8 | Per-site budget **enforced on-chain** by a small Rust policy contract, built only if the day 1 spike passes by Dec 22. The same contract holds an optional list of approved sellers (D46, asked by the user 2026-12-27). Terminals choose it when pairing (D47); its sellers then share the daily limit, and standard x402 shops accept the terminal (D48) | P1 |

### 7.3 Paying 402s
| ID | Requirement | Pri |
|---|---|---|
| PAY1 | Detect a 402 and parse it as **x402** into a normalized payment request, using the final URL after redirects (**MPP charge parsing: P1**, D22; built 2026-12-25, D38) | P0 |
| PAY2 | Reject invalid requests: bad or absurd amounts, wrong network, unknown asset (matched by contract ID), payment to your own wallet, expired. If no option fits, say which networks and assets the site wanted. | P0 |
| PAY3 | Check the **balance**, the **daily cap**, the **site budget** and whether the site is muted before signing; deny with a clear message if any fails | P0 |
| PAY4 | Approval sheet: site domain shown prominently (punycode for internationalized names), payee, amount, what you get, remaining cap and site budget, and a "Trust this site for 30 days" checkbox | P0 |
| PAY5 | Pay automatically only when the site is trusted, the amount ≤ the auto-pay limit and the site isn't rate-limited; otherwise ask | P0 |
| PAY6 | **Sign only after approval, once per request.** A retry reuses the same signed payment, so nobody is ever charged twice. | P0 |
| PAY7 | One payment at a time per device; amounts in progress count against the cap and balance | P0 |
| PAY8 | Retry the original request with the payment and show the paid content | P0 |
| PAY9 | If the price changes after paying, stop and say so; never sign a second payment for one request (D50; it asked again until 2026-12-30) | P0 |
| PAY10 | **Payment links**: `https://<app>/pay?url=<402 resource>` opens the web app's approval sheet (works on mobile and from QR codes) | P0 |
| PAY11 | Payments over the daily cap are denied as "Limit reached" (no override; changing the limit is L5, not built) | P0 |
| PAY12 | MPP session (streaming) payments | P2 |

### 7.4 Surfaces
| ID | Requirement | Pri |
|---|---|---|
| S1 | **Web app (PWA)**: onboarding, dashboard, approval sheet, payment links, pairing approval, devices, history, settings | P0 |
| S2 | **Extension**: pays 402s on page loads (**GET only**), popup approval, retry; popup shows balance, cap, recent payments and a "Trust this site" toggle | P0 |
| S3 | **Extension**: one approval window per site at a time; after 3 rejections in an hour, the site is muted for an hour | P0 |
| S4 | **Extension**: badge showing paid items on a page it can't pay (images, scripts, in-page calls); a clear message for non-GET 402s | P1 |
| S5 | **Extension**: disabled in incognito windows | P0 |
| S6 | **CLI**: `stellar-pay login [--print]`, `pay <url>`, `balance`, `limits`, `history`. Own device key with a 1 USDC/day cap. `--print` shows a pairing link and QR code for servers without a browser. | P1 |
| S7 | **SDK** (`payFetch`) and in-page provider (`window.stellarPay`) | P2 |
| S8 | **CLI**: an optional list of approved shops. Once it exists, any other site is refused before signing. Adding a shop or deleting the list needs a person at the terminal. Client-side (added 2026-12-26, user OK) | P1 |

### 7.5 History and control
| ID | Requirement | Pri |
|---|---|---|
| H1 | Payment history: site, path (no query string), amount, protocol, time, status, transaction hash linking to a block explorer | P0 |
| H2 | Statuses include "paid, not delivered" when the site took payment but returned an error | P0 |
| H3 | "Clear history" | P0 |
| H4 | Trusted-sites list: see and remove trust | P1 |
| H5 | Spending summary by site and by day | P2 |

### 7.6 Demo merchants and setup (part of the repo)
| ID | Requirement | Pri |
|---|---|---|
| M1 | Paid article: x402, 0.05 USDC | P0 |
| M2 | Paid AI endpoint (a canned or small-model answer, labeled in the README): MPP charge, 0.02 USDC (moved to P1 at G1, D22; built 2026-12-25, D38) | P1 |
| M3 | Paid file download: x402, 0.25 USDC (above the auto-pay limit, so it always asks) | P0 |
| M4 | "Drain" demo page that tries to pay 0.09 USDC in a loop, to show the site budget and rate limit stopping it | P1 |
| M5 | Testnet faucet endpoint: 2 USDC per claim, one claim per 10 minutes per wallet | P0 |
| M6 | `pnpm run setup` works on a **freshly reset testnet**: keys, funding, USDC trustlines for merchants, contract checks, TTL extension | P0 |
| M8 | Any testnet shop can settle Penny payments through our facilitator, with shared limits, a seller guide and an example shop (D34) | P1 |
| M7 | Health check at start-up naming any external service that's down (RPC, facilitator, relayer, faucet balance) | P0 |

## 8. Key user flows

**F1. First run (web app)**
Open the app → "Create wallet" → passkey prompt → wallet deployed (fees sponsored) → web device key added with a 5 USDC/day cap → backup-passkey warning → "Get test funds" → balance shows 2 USDC.

**F2. Pair the extension**
Install the extension → it shows code `K7Q2XM` and opens the web app → the web app shows "Chrome extension · 5 USDC/day · code K7Q2XM" → codes match → approve with the passkey → the extension confirms its key on-chain → ready.

**F3. First visit to a site (ask)**
Visit the demo article → 402 (x402, 0.05) → the site isn't trusted → approval sheet → user ticks "Trust this site for 30 days" and approves → signed once → page reloads with the payment → article shown → receipt saved.

**F4. Auto-pay on a trusted site**
Open another article on the same site → 0.05 ≤ 0.10, trusted, within budget, cap and balance → paid without a prompt → the popup lists it under recent payments.

**F5. Above the auto-pay limit**
The download costs 0.25 → approval sheet even though the site is trusted → approve → paid → download starts.

**F6. Limits hold**
The drain page tries to take 0.09 every second → the rate limit forces prompts, then the 1 USDC site budget stops it → "Limit reached." Separately, a payment over the daily cap is denied with the same message.

**F7. Revoke**
Web app → Devices → "Chrome extension" → Revoke → passkey → the extension's next payment fails on-chain and it shows "This device was disconnected."

**F8. Agent (CLI, P1)**
`stellar-pay login` → browser opens the web app's approve page with matching codes → approve → `stellar-pay pay https://…/ai/answer?q=…` → prints the answer and the transaction hash.

## 9. Non-functional requirements

- **Security:** the passkey never leaves the authenticator and is used only in the web app. Device keys are non-extractable where the platform allows it. The on-chain policy is the real limit; client checks are UX and defense in depth. Each payment is bound to one request (asset, amount, payee, network, expiry ≤ 120 s) and signed once.
- **Trust UI:** always show the site's domain and the payee address. Untrusted sites always ask. Trust expires after 30 days.
- **Privacy:** history stores site and path only, never query strings. "Clear history" is available. Extension off in incognito.
- **Reliability:** payments in progress are saved before signing and checked again if the extension restarts, so none stays "pending" forever.
- **Performance:** auto-pay round trip under 5 s on testnet. The approval sheet appears in under 500 ms.
- **Accessibility:** the approval sheet works by keyboard and is labeled for screen readers.
- **Honesty:** the README states what's mocked (the AI answers, if canned), which limits are on-chain versus client-side, and that this is testnet only.

## 10. Success metrics

**Hackathon (judging: working product 30 / innovation 25 / market fit 25 / code quality 20)**
- A judge runs `pnpm run setup && pnpm demo` and completes F1–F5 without help.
- The README links real testnet transactions: an x402 payment, an MPP payment (only if P1 MPP ships), an over-cap failure, a revoked-device failure, and (if L8 ships) a site-budget failure. The failures prove the limits are on-chain.
- Unit tests cover parsing both protocols, every rule in the approval logic, amount handling and the payment queue.

**Long term**
- Time to first payment under 60 s; share of payments made automatically versus by prompt
- Number of merchants returning 402s that Penny can pay
- Monthly active payers and median payment size

## 11. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Facilitator or MPP server rejects smart-account payers, or fees are mis-estimated | Day 1 go/no-go. Fallbacks: delegated G-address signers, then a small "pocket money" float per device. The README says which shipped. |
| Passkeys can't be used outside the web app's domain | By design: the passkey lives only in the web app; other surfaces pair |
| Testnet resets or state expires before judging | `pnpm run setup` rebuilds from an empty testnet; README hashes are evidence, not dependencies |
| Shared testnet services are down during judging | Start-up health check; README lists external dependencies and what still works |
| An extension can't attach headers to every request | GET page loads only; viewer-page fallback |
| Judges won't install an extension | Lead with the web app and payment links |
| Not many real sites accept 402 payments yet | Demo merchants now; SDK and merchant directory on the roadmap |
| Faucet runs dry | 2 USDC per claim, rate-limited, funded generously in setup |

## 12. Milestones (8 days)

Summary only. The detailed task list, dependencies, gates and live status are in **`ROADMAP.md`**; when the two differ, `ROADMAP.md` wins and this table is updated.

| Date | Milestone |
|---|---|
| Dec 21–22 | **Spike (go/no-go):** passkey wallet, device key under the spending-limit policy, one x402 and one MPP payment from the smart account; check that cap usage is readable and how keys plug into the kit. Decide on the fallback and on L8. |
| Dec 23 | `core`: adapters, validation, approval logic, queue, sign-once receipts, amount handling, plus unit tests |
| Dec 24 | `pnpm run setup` from an empty testnet, demo merchants, faucet, `/relay` fee sponsor, health check; web app onboarding |
| Dec 25 | Web app: approval sheet, payment links, devices, history; pairing approval page; F1, F3–F5 end to end in the web app |
| Dec 26 | Extension: pairing, GET 402 detection, approval window, retry, popup; F2–F6 |
| Dec 27 | Revoke (F7) and the scripted integration run; then L8 (Rust site budget) if the spike passed, otherwise the CLI (P1) |
| Dec 28 | README, How to run, AGENTS.md, transaction hashes, a fresh-clone test on a clean machine |
| Dec 29 | Buffer; submit before 21:00 UTC+1 |

## 13. Open questions
1. Does the OpenZeppelin spending-limit policy measure the period in ledgers or by time, is usage readable, and does it count SAC `transfer` calls inside third-party-submitted auth entries? (Spike.)
2. Do the OpenZeppelin x402 facilitator and the MPP server settle payments signed by a **smart account**, with correct fee estimates? (Spike.)
3. Can the kit sign with a non-extractable WebCrypto key through a callback? (Spike.)
4. Which testnet USDC source can fund the faucet account without a manual browser step?
5. When is the next testnet reset scheduled?

## 14. Hard questions (product view)

> The full technical pre-mortem is in `ARCHITECTURE.md` §16. This section covers what it means for the product. **All changes below were applied to §1–§13 on 2026-12-21**; this section is kept as the reasoning behind them.

### 14.1 What would break, as a user would see it
| # | What the user would see | Cause (ARCHITECTURE §16) | Product answer |
|---|---|---|---|
| 1 | "Payment failed" on every merchant, even though the wallet has money | Facilitator or MPP server rejects smart-account payers (B1, B2) | Day 1 go/no-go. Fallback is a "pocket money" key with a small float, stated in the README |
| 2 | The extension asks for a passkey and nothing happens | Passkeys are tied to the PWA's domain (B3) | Extension pairs through the PWA; all passkey moments happen in the PWA |
| 3 | A judge opens the project in January and nothing works | Testnet reset or archived state (B4) | `pnpm run setup` rebuilds everything from scratch |
| 4 | Charged twice for one article | Unsafe retry (B11) | Sign once per request; never re-sign automatically |
| 5 | "Expired" after leaving the approval open | Signature lifetime (B7) | Sign only after approval; clear "request expired, try again" |
| 6 | Payment stuck at "pending" forever | Extension worker killed (B8) | Reconcile pending payments when the extension wakes up |
| 7 | "Get test funds" does nothing | Faucet empty or rate-limited (B13) | 2 USDC per claim; clear "faucet empty" message |
| 8 | Judges see no Soroban/Rust work | No custom contract (B14) | Optional per-site budget contract (see 14.4) |

### 14.2 Edge cases the requirements didn't cover
| # | Case | Requirement (applied) |
|---|---|---|
| E1 | A site drains the daily cap with many small payments | **New P0:** per-site budget per day plus a rate limit on auto-payments |
| E2 | Not enough balance | **New P0:** check balance before signing; show "Top up" |
| E3 | Several paid requests at once | **New P0:** pay one at a time per device |
| E5 | Malformed or absurd amounts | **New P0:** reject invalid payment requests |
| E8 | 402 on a form submission (POST) | Extension handles page loads (GET) only; others show "this site needs in-page payment" |
| E9 | Redirect to a different site that wants payment | Show the final site in the approval sheet |
| E10 | The price changes between showing the sheet and paying | Stop and say so; never sign a second payment (D50) |
| E11 | Paid but the site didn't deliver | New receipt state "paid, not delivered" with the transaction hash |
| E12 | Images or scripts on a page want payment | Extension icon badge (S4, P1); no payment in the MVP |
| E13 | Look-alike domains | Show the domain prominently, punycode for internationalized names |
| E14 | "Trust this site" lasts forever | Trust expires after 30 days |
| E15 | A site spams approval popups | One popup per site at a time; muted for an hour after 3 rejections (S3) |
| E16 | Only passkey lost | Warn in onboarding (W5); backup passkey is P1 (W6) |
| E18 | Payment history reveals browsing | Store site and path only (no query strings); "Clear history" |
| E19 | Incognito windows | Extension disabled in incognito for the MVP |
| E20 | Agents on servers can't open a browser | `stellar-pay login --print` shows a pairing link and QR code |

### 14.3 What was overengineered (cut)
1. **Four surfaces.** Now: **P0 = PWA + extension.** CLI drops to P1 (only if day 6 is free). SDK and `window.stellarPay` drop to P2. A judge needs to see one great flow in the browser, not four partial ones.
2. **Passkey approval for over-cap payments (old PAY4).** Removed; now PAY11. Over the cap means "raise your limit in the app."
3. **Three site modes (auto/ask/block) plus per-site overrides.** Replace with one switch per site: **trusted** or not.
4. **Playwright end-to-end tests.** Replace with unit tests plus one scripted testnet run whose transaction hashes go in the README.

### 14.4 One thing added
A small **Rust policy contract: a per-site budget per day**, enforced on-chain. It closes E1 properly and gives the project real Soroban code. Build it only if the day 1 spike passes by Dec 22. It is now requirement L8 and replaces the earlier merchant-allowlist idea.

### 14.5 Revised scope at a glance (applied)
| Area | P0 | P1 | P2 |
|---|---|---|---|
| Surfaces | PWA, extension (page-load 402s) | CLI | SDK, `window.stellarPay` |
| Limits | On-chain daily cap per device, auto-pay limit, per-site budget (client) | Per-site budget on-chain (Rust) | none |
| Protocols | x402 | MPP charge (D22) | MPP session |
| Safety | Balance check, one payment at a time, sign once, trust expiry | Second passkey | |
