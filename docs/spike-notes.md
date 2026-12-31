# Spike notes (day 1, gate G1)

> Evidence from testnet. **Append only**: never rewrite earlier results (Constraints.md §1.2).
> Each answer needs a tx hash or a code link. Then update ARCHITECTURE.md, ARCHITECTURE_ESSENTIALS.md, Decision.md and ROADMAP.md.

**Run 1: 2026-12-21, Stellar testnet (protocol 30), branch `spike/phase-2-testnet`.**
Scripts: `scripts/spike/01-accounts.ts` … `06-webcrypto.ts`. Raw step log: `scripts/spike/.state/evidence.jsonl` (git-ignored, holds no secrets); the hashes below are copied from it. Every hash can be checked on https://stellar.expert/explorer/testnet.
The passkey in this run is a **software P-256 authenticator** (`scripts/spike/lib/soft-passkey.ts`) that produces real WebAuthn assertions checked by the on-chain WebAuthn verifier. A browser passkey is proven in R5, not here.

**Shared services that day:** Soroban RPC and friendbot worked. **Horizon testnet timed out** (25 s), and so did the **SDF smart-account relayer proxy** ("fetch failed"). The spike therefore deploys with its own funded deployer through RPC, runs the x402 facilitator locally (the official `@x402/stellar` facilitator scheme with a friendbot-funded key), and sets the kit's `horizonUrl: false`.

## Shared contract IDs (R2.01)
Each instance was read from the chain, and its executable WASM hash was compared with the kit's defaults (`01-accounts.ts`).
- WebAuthn verifier: `CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F` (WASM `e63a030d…`) ✅
- Ed25519 verifier: `CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4` (WASM `60e8798d…`) ✅
- Spending-limit policy: `CC3CEYQAP6NPNFIYSWL5MVZRCPJZGWX4XO7WDEJOUVGO2FZX5OONYPA5` (WASM `9bc17db0…`) ✅
- Account WASM hash: `c514d35e…` (stellar-accounts v0.8.0): uploaded, 48,273 bytes ✅
- Also seen: threshold policy `CAZ2WFUDXGX265LOEARFEOYYUL6F4BYWXZLGUAWZNJY3MRFPNLSZVS4S`; USDC SAC `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` (issuer `GBBD47IF…FLA5`)
- Spike accounts: funder `GDS4RKMF…Q5ZB`, merchant `GAFDJKE6…YFVX`, facilitator `GDVOA4Q7…L7ZS`, MPP server `GCWY2OEO…H2C4`. USDC trustlines: `ea0c52a4…`, `450ae953…`, `ae729cf6…`

**Smart account (R2.02):** `CD6V3XROGIJSNCVNI2HHZK5MCEM26PV2YUZLP7GVI5TXYJUGUGG46DOP`, deploy tx `0dc63ef155d225123d25a2819e4dba21b2e53ee528c2a1d1cdd44e6045fd5bde`. The signer is the passkey, under the `Default` rule `owner`. Deployed through a **dedicated funded deployer** (the funder key), never the kit's shared default deployer. The relayer path is **not proven**: the first attempt (`CBXCAPVG…BZDP`) failed with "fetch failed" and was never deployed. Funded with 10 USDC: `f216fa86f34c412a22a7033b2feb7771a6a3d8d067b483e908fdb2b441fd0719`.

## V1. Do the x402 facilitator and MPP server accept a smart-account (C-address) payer? Are fees simulated correctly? (R2.05, R2.06)
- **x402: yes on-chain, but the stock facilitator needs two changes.**
  - **Client works as shipped.** `@x402/stellar` `ExactStellarScheme` takes a C-address payer through its `authorizeEntry` hook, which the spike points at the kit's `signAuthEntryWithSigners(entry, [device Ed25519 signer], { contextRuleIds: [dev:web] })`.
  - **Settled:** two 0.05 USDC payments, signed only by the device key under rule `dev:web`. The policy counted both (0.05, then 0.10 total):
    - `e0684e8f46d29d3673f11ed551d5bfd1d6d64596e61cda2b6814205ce831d93a`
    - `b8ded6dd9545a9eb04e457425376a442207f536f1b80195e3720705ca7c225a7`
    - `d7de36f7d13a9d08a057aecd7ae5ad468fc60f30e228cbe202011e97e13ef9ed`, a rerun after refactoring the script
  - **Blocker 1, fees (B2).** The stock facilitator (`@x402/stellar` 2.34.0) caps the settlement fee at **50,000 stroops**. A smart-account payment simulates far above that, because `__check_auth` runs the verifier and the policy:
    - **3,792,848 stroops (~0.38 XLM)** for the first payment of a rule, which creates the policy's spending-history entry;
    - **349,118 stroops (~0.035 XLM)** for later payments.
    - Result: `invalid_exact_stellar_payload_fee_exceeds_maximum` until `maxTransactionFeeStroops` was raised to 5,000,000. Fees are *simulated* correctly; they are just over the default ceiling.
  - **Blocker 2, events.** The facilitator rejects any contract event that isn't `transfer` (`invalid_exact_stellar_payload_event_not_transfer`). The spending-limit policy emits `spending_limit_enforced` (from `CC3CEYQA…`) during `__check_auth`.
    - The settled runs used a **spike-only patch** (`X402_ALLOW_POLICY_EVENT=1` in `03-x402.ts`) that drops exactly that event from exactly that contract before the stock check. Nothing else blocked settlement.
    - **Any facilitator we don't run ourselves will reject a policy-guarded smart account today**, unless it was built with both changes. Checked: no matching upstream issue in `coinbase/x402`. The OZ hosted facilitator's `/supported` returns 401 without a key, so it is untested.
- **MPP: no, `@stellar/mpp` 0.7.1 does not work on SDK 17.4.0.** This is the X2 go/no-go, and it failed on both sides, before the C-address question even came up:
  - **Control:** the official charge client paying from a plain G-account crashes: `TypeError: envelope.v1 is not a function`, an SDK-15 accessor that is a property in SDK 17.
  - **Smart account:** the credential was built with mppx's own `Challenge`/`Credential` helpers; the transfer is `from` = the C-address, and the device key signed through `dev:web`. The official charge server crashed inside verification: `TypeError: txEnvelope.switch is not a function` (same SDK 15→17 cause). mppx masks it as a 402 "Payment verification failed".
  - **No funds moved:** balance unchanged, policy unchanged.
  - **Even with a fixed SDK**, the 0.7.1 server rejects C-address payers by design: `publicKeyFromDID` calls `Keypair.fromPublicKey` on the DID (`@stellar/mpp/dist/charge/server/Charge.js:956–977`). This is tracked upstream as stellar/stellar-mpp-sdk#90, "support contract-account payers", open since 2026-10-05. Upstream `main` targets SDK `^17.4.0` but is unreleased.

## V2. Spending-limit policy: period unit, readable usage, counts third-party-submitted transfers? (R2.03, R2.07)
- **Rule `dev:web`:** ruleId 1, added by the passkey (admin): `7f90e0e40b7ffd2530383a8c8ede8b750ce1e113424aaca828c401492e566bf2`. `CallContract(USDC SAC)`, Ed25519 device signer, spending-limit policy at 5 USDC.
- **Period unit: ledgers.** `period_ledgers` 17280 (`LEDGERS_PER_DAY`, about 24 h at 5 s per ledger). It is a rolling window over `spending_history`, not a calendar day.
- **Usage is readable.** `get_spending_limit_data(rule_id, account)` returns `spending_limit`, `period_ledgers`, `spending_history` and `cached_total_spent`. Read through simulation (`lib/common.ts` `spendingLimitData`); the kit's `SpendingLimitPolicyClient` threw `this.deps.getSmartAccount is not a function` when built on its own, so use `kit.policyClients.spendingLimit()`.
- **Counts third-party-submitted transfers: yes.** x402 payments submitted by the facilitator's account moved `cached_total_spent` 0 → 0.05 → 0.10 USDC.
- **Over-cap fails on-chain: yes (R2.07).**
  - **Over-cap run:** 4.89 USDC of cap left; tried a 5 USDC transfer signed by the device key.
    - Enforcing simulation: rejected, `HostError: Error(Auth, InvalidAction)`. The policy's panic inside `__check_auth` surfaces as an auth failure; the specific `SpendingLimitExceeded` (#3221) code is not in the simulation error string.
    - Submitted anyway, preflight skipped: **FAILED on-chain, `7d248cd740ca1535f12913f2ef09705e18af687bd24def03e084175dd68d0ec4`** (ledger 6366757). Policy total unchanged (0.11).
  - **Control, same forced-submit method, 0.01 USDC:** **SUCCESS, `9f06e6481fcf9be858936961825554a7dac9480b1289f43277a418d4d55019ea`**. The policy counted it (0.10 → 0.11). So the failure comes from the cap, not from the submit method.
  - Two earlier forced attempts failed for a footprint reason; they prove nothing about the cap and are listed only for completeness: `f301302c…`, `361c1995…`.

## V3. Can the kit sign with a non-extractable WebCrypto Ed25519 key? (R2.04)
**Yes.**
- **The key:** `crypto.subtle.generateKey({ name: 'Ed25519' }, false, ['sign','verify'])` gives `extractable: false`, and exporting the private key as pkcs8 throws.
- **The callback:** the kit's `AuthDigestSigner` interface (`signer` + `signAuthDigest(digest)`) lets WebCrypto sign the 32-byte auth digest. No secret bytes ever leave `crypto.subtle`.
- **On-chain proof:**
  - Rule `dev:webcrypto` (ruleId 2, cap 1 USDC/day), added by the passkey: `5e155dc349d595e4ed4c70feccd715e4fd18cea4f85ea81c058f5430f55e7169`.
  - A 0.01 USDC payment signed with the WebCrypto key: **SUCCESS, `bde45fb63272799c0e3eb408079fe6f2faef4f5e67e6b6b3afa51abdf977d72e`**. The policy counted 0.01.
  - That key existed only in the process, so rule 2 is now orphaned. It's harmless on testnet, and R5 revoke can remove it.
- **Also found:** `connectWallet` only reconnects if kit storage still holds the credential record written by `createWallet` (birth WASM hash, creation tx and ledger), or if an indexer confirms the wallet's birth. Otherwise it throws `WalletProvenanceError` (2005). The spike now persists kit storage (`lib/kit.ts` `PersistentStorage`). **The PWA must persist the kit's storage in IndexedDB.**

## V4. Exact x402 v2 and MPP header names (R2.08)
Recorded in `scripts/spike/fixtures/` (see its README). R3.04 copies them into core fixtures.
- **x402 v2** (`@x402/hono` 2.34):
  - 402 carries **`PAYMENT-REQUIRED`**: base64 JSON, `x402Version: 2`, `accepts[]` with `scheme: exact`, `network: stellar:testnet`, `asset` = SAC contract ID, `amount` in base units, `payTo`, `maxTimeoutSeconds: 300`, `extra.areFeesSponsored: true`.
  - The retry sends **`PAYMENT-SIGNATURE`**.
  - Success returns **`PAYMENT-RESPONSE`**.
  - No v1 server was run.
- **MPP charge** (`@stellar/mpp` 0.7.1 / mppx 0.6.31):
  - 402 carries **`WWW-Authenticate: Payment id=…, realm=…, method="stellar", intent="charge", request=<base64url JSON>`**.
  - The credential is sent as **`Authorization: Payment <…>`**.
  - The receipt comes back as `Payment-Receipt` (mppx). It was not observed, because no MPP payment succeeded.

## V5. Does a single-use DNR header rule + reload pay a 402 page? (R2.09)
Not run in this session. It needs a throwaway MV3 extension loaded in a real Chrome, which is a manual step for the user (see ROADMAP R2.09).

## V6. Stellar CLI `stellar-<name>` plugin resolution (P1)
Not part of the day 1 spike (P1).

## Testnet reset date and USDC source (R2.10)
- **Reset:** the Stellar docs (https://developers.stellar.org/docs/networks, checked 2026-12-21) say: "There are no more resets scheduled for 2026"; resets are announced at least two weeks ahead. So **no reset can happen before the 2026-12-29 deadline**. Setup must still work on an empty testnet (rule 11).
- **USDC source:** testnet USDC (issuer `GBBD47IF…FLA5`) can be bought on the **testnet DEX** with friendbot XLM. A `pathPaymentStrictReceive` of 20 USDC for at most 5000 XLM worked: `c07ad82e3d89a6cea64277f8113c16a43ae18e53cf74311020f017585cb29377`. `pnpm setup` can fund the faucet account this way without Circle's faucet. Horizon was down, so the path was sent directly without a path query.

## Gate G1 verdict (R2.11)
**Proposed, pending the user's confirmation.**
- **Main path (smart account + device key + on-chain cap) works for x402.** Signing works with a raw key and with a non-extractable WebCrypto key; the cap holds on-chain. The condition: Penny needs a facilitator that allows the policy event and a realistic fee ceiling. Options for G1:
  - (a) run our own facilitator in `apps/merchants`, the official scheme with those two settings;
  - (b) file the two changes upstream and use a hosted facilitator if one accepts them in time.
- **MPP cannot work on the main path with 0.7.1.** It crashes on SDK 17, and even fixed it rejects C-address payers. Options:
  - (1) MPP → P1, ship x402 only (R1.11 option (b));
  - (2) MPP through a delegated-G or pocket-float fallback, which needs the user (fallback ladder);
  - (3) wait for an upstream release with SDK 17 and #90.
- **L8 (site-budget contract) allowed:** depends on the path chosen. The main path holds by Dec 22 for x402.
- Path chosen: _pending_
- Confirmed by the user on: _pending_

### G1 decision, 2026-12-21 (appended)
- **MPP:** the user chose **"MPP to P1, x402 only"** (option (1)); recorded as Decision D22. R2.06 is cut from P0; MPP work moves to P1 (R3.06, R4.04, R6.09, new R8.07).
- **Main path confirmed for x402:** smart account + device key + on-chain spending limit. No delegated or pocket-float fallback.
- **Still open:** which x402 facilitator settles payments for policy-guarded accounts (R2.13): our own in `apps/merchants`, or a hosted one once it accepts the two changes. L8 may start per G2, since the main path held by Dec 22.

### Product facilitator settles a smart-account payment, 2026-12-21 (appended; R4.12, R2.13)
- **Settled through `apps/merchants/src/facilitator.ts`**, with no spike-only patch: the official `x402Facilitator` + `@x402/stellar` 2.34 exact scheme, a fresh friendbot-funded fee key, `maxTransactionFeeStroops` 5,000,000, and the D23 tolerance (drops only `spending_limit_enforced` from `SPENDING_LIMIT_POLICY`). **`c9f3df5dc9bae89dda0e27bfb96d533e1c006a64b40869f3c1e9467fe80fe868`**.
- 0.01 USDC from the smart account `CD6V3XRO…6DOP`, signed only by the device key under rule `dev:web`. Smart account 9.83 → 9.82 USDC; the policy counted it (`cached_total_spent` 0.16 → 0.17 USDC).
- The settle-time simulation emitted 10 events (one `spending_limit_enforced` from our policy). Recorded in `apps/merchants/test/fixtures/x402-settle-simulation.json`; the unit tests show the stock check refuses it (`event_not_transfer`), the tolerance lets it pass, and the same event from another contract still fails.
- Run: `pnpm --filter @penny/spike exec tsx 05-facilitator.ts`.

### Paid article route on testnet, 2026-12-21 (appended; R4.03)
- `GET /article/hello-paid-web` on the real merchants app (`createApp`: route, in-process facilitator) answered 402 asking for `500000` base units of `CBIELTK6…DAMA` (our USDC SAC), `payTo` the article merchant, `maxTimeoutSeconds` 300 (core caps signatures at 120 s anyway).
- Paid from the smart account `CD6V3XRO…6DOP`, signed only by the device key (`dev:web`): **`2f7afe5442492f142e5501382825fb4defc0a59046358f000e8a2de52efd176b`**. 200 `text/html`, title "Hello, paid web". Smart account 9.82 → 9.77 USDC; policy total 0.17 → 0.22 USDC.
- The payer side was the kit + the official x402 client (as in the spike), not yet `pennyFetch`: that is R3.18.
- Run: `pnpm --filter @penny/spike exec tsx 06-article.ts`.

### Paid file route on testnet, 2026-12-21 (appended; R4.05)
- `GET /files/stellar-testnet-cheatsheet.txt` on the real merchants app answered 402 for `2500000` base units (0.25 USDC) of our USDC SAC, `payTo` the files merchant.
- Paid from the smart account via the device key (`dev:web`): **`9b0a87c3a5122eef0fbd75c893cf5d1203cfe850f8ddbbdc0f9f570c528e74fa`**. 200 `text/plain`, `Content-Disposition: attachment`. Smart account 9.77 → 9.52 USDC; policy total 0.22 → 0.47 USDC.
- Payer side: the kit + official x402 client (not yet `pennyFetch`, R3.18). Run: `pnpm --filter @penny/spike exec tsx 06-article.ts /files/stellar-testnet-cheatsheet.txt`.

### Faucet route on testnet, 2026-12-21 (appended; R4.06)
- `POST /faucet {wallet}` on the real merchants app sent 2 USDC (USDC contract `transfer`, G → C) from the spike funder to the spike smart account: **`1344c6a16b203795fdd072d39dadd82d36d16697e9e88d17d61599cba069639a`**. Wallet 9.52 → 11.52 USDC.
- An immediate second claim for the same wallet: 429 `rate_limited`, `retryAfterSeconds` 596.
- Run: `pnpm --filter @penny/spike exec tsx 07-faucet.ts`.

### Health check on testnet, 2026-12-21 (appended; R4.08)
- `GET /health` on the real merchants app, set up so one check must fail: rpc ok; facilitator ok (fresh friendbot key); faucet ok (spike funder, 8 USDC); **trustlines fail, `merchant_trustline_missing`, `ai,files`** (fresh keys without trustlines); relayer skipped, `relayer_key_missing`. Status 503.
- Run: `pnpm --filter @penny/spike exec tsx 08-health.ts`.

### Penny's own pipeline pays on testnet, 2026-12-21 (appended; R3.18)
- `createPenny(platform, config, chain).fetch` paid `GET /article/hello-paid-web` on the real merchants app. Payer side is all `@penny/core`: device key generated by core's key store (non-extractable WebCrypto Ed25519), `decide()` → ask `untrusted_site`, approver yes, one signature through the device signer, receipt persisted, retry, receipt parsed.
- Rule `dev:r318` (ruleId 3, 1 USDC/day) added by the passkey for that key: `c97a29f3c7adf84aacf216df161a234fa942ff5700d5a870be17683e12883c54`.
- **Payment: `899d8dd6b227745443eda02219d9a25b85f080f179ae7290c366517956dcb80e`.** 200, "Hello, paid web". Receipt `settled` with that tx hash; the stored signed payload was dropped at the final state. Smart account 11.52 → 11.47 USDC; the rule's policy counted 0.05 USDC.
- Platform for Node in the run: Dexie over fake-indexeddb (as core's tests). Run: `pnpm --filter @penny/spike exec tsx 09-pennyfetch.ts`.

### OZ relayer upstream, 2026-12-21 (appended; R4.07)
- The OpenZeppelin Channels docs (relayer 1.3.x and 1.10.x, read 2026-12-21) document the self-hosted route `POST /api/v1/plugins/{plugin-id}/call` with `Authorization: Bearer <key>`, bodies wrapped as `{"params": {"func", "auth"}}` or `{"params": {"xdr"}}`, and `{success, data: {transactionId, status, hash}, error}` responses. They do **not** state a hosted testnet endpoint path, its auth header, whether its body is wrapped, or where a testnet API key comes from (only `https://channels.openzeppelin.com` appears, in a client example).
- smart-account-kit 0.11.1 posts bare `{func, auth}` or `{xdr}` JSON to `relayerUrl`, with no credentials. So `/relay` must add the key and possibly wrap the body; which one depends on the upstream, which is not documented. R4.07 waits on a key and the upstream URL (R2.12).

### `/relay` as our own fee sponsor, 2026-12-21 (appended; R4.07, D24)
- smart-account-kit 0.11.1 with **only** `relayerUrl` (no deployer secret) uses its auth-entry deploy route: it posts `{func, auth}` with its shared deployer's auth entry already signed. Our `/relay` made a fresh friendbot-funded sponsor the transaction source and fee payer; the sponsor never funded, paid for or signed as the shared deployer.
- Deploy through `/relay`: wallet `CCXGWNXEAHZQEJKDMERLATP26727NEJ2DH67OB3TDP7EGXLSXLWM3JFC`, tx `eb2046f1664e79ea5ea337dead7cfbb26f36bde99e07080b20ae502951e6907a`, fee charged 874,925 stroops.
- Passkey-signed admin change through `/relay` (add rule `dev:relay`, 5 USDC/day, ruleId 1): `73f7bd08702bc287857b55d81330347a783aef7556aec9262f6277fe7fe1e5ae`, fee charged 3,060,581 stroops.
- `/health` reported `relayer: ok` with the sponsor address. Run: `pnpm --filter @penny/spike exec tsx 10-relay.ts`.

### PWA onboarding code on testnet, 2026-12-21 (appended; R5.03)
- Core's `createPasskeyWallet` (what `/onboard` calls) with a kit configured like `createPasskeyKit` (relayer = `RELAYER_URL`, indexer and Horizon off), a software passkey and in-memory storage, against the running `pnpm demo`: wallet `CBXB2P3KXNVEWFSPUZQEXYIWQVPSLHG3JZLMVALF6B3TGZ7N2MOLLVZA` deployed through `/relay`, tx `e2b4a0e2b5e6da40c11a1c975b08b967ebdaac5a94d174cd2b0e192872b26861`; after `disconnect()`, `connect()` restored the same wallet from the stored credential. Run: `scripts/spike/11-onboard.ts`.
- In the in-app browser, `/onboard` built and reached `navigator.credentials.create` (Chrome logged its `pubKeyCredParams` notice); the system passkey prompt needs a person, so a real-passkey deploy is still to be confirmed by the user.
- With the indexer off (it isn't a configured endpoint), `connect()` only finds wallets this browser created or connected; another browser profile can't find the wallet yet (R5.14).

### Web device rule at onboarding, 2026-12-21 (appended; R5.04)
- `scripts/spike/11-onboard.ts` (extended) against the running demo: wallet `CBEF2WCLLTE36XC3VWFS37HYUEIPGQ46D747DZRUHHL55SICAZ2KVYES` deployed through `/relay` (`fc402cca851f65e5464d3dfc8c31747e0102bfebcccf446fdbe5eb2a01f94406`), reconnected, then core `addDevice` added rule `dev:web-31bff1` (ruleId 1) with a key from core's key store, signed by the passkey and submitted through `/relay`: `dd521ad054a5f7afa7791713f1e29b422a285ac775a6dd365c8248aa5b8309e1`.
- `addDevice` re-read the rule on-chain with the pairing check (USDC only, one Ed25519 signer = this key, spending-limit policy) before saving the device. The policy reads back `spending_limit` 5 USDC, `period_ledgers` 17280.

## 2026-12-21 · R5.06: paying a `/pay?url=` link in the browser
- A device key was generated in the PWA's own IndexedDB through core's key store (`web-r506`, public key `GA4EERJC…YJE6`); `scripts/spike/12-add-device.ts` added its rule on the spike wallet `CD6V3XRO…6DOP` with the spike soft passkey: rule `dev:r506`, id 4, 1 USDC/day, tx `e2f709701e3f9cb8da13b715c42b77ec0a77b92303c0445b0a8cd25270db69ff`.
- In the in-app browser, `/pay?url=` paid the demo article: tx `93c150c465560bd6fe87eec7441dbaa17344e7e7827fb186410054c83b895e72` (0.05 USDC), shown in a sandboxed iframe; then the demo file: tx `90069eb3124a763c717efbe1602a81419646f5a4ab40c4c4fcd2e9b0b60fb5b9` (0.25 USDC), offered as a download.
- Two more 0.05 payments settled while debugging: `e00825e38c0087eaceb4a8bed4a50f169585af393ba4cbe1e716f2b7f1078564` (from the page) and `7b5580c900d877de5cac72d3fdac04e8cf34355cb5d8c62b50f5f5e3d6eec744` (the same pipeline run by hand in the page, timed: approve → ledger closes 1.4 s → sign → resend → 200 after ~7 s).
- Found: React StrictMode runs effects twice in development, so `/pay` started two `penny.fetch` calls; the approved one could be the cancelled one, leaving the page stuck while the payment settled anyway. Fixed by keeping one attempt per visit in a ref. No double payment happened: only one of the two was ever approved.
- After the payments, home read 0.40 of 1.00 USDC from the policy and the balance fell 11.47 → 11.07.
- Three rejections in a row muted `localhost:8787` for an hour, as designed (E15).

## 2026-12-21 · R5.08: revoking a device
- Core `createPasskeyWallet().revokeDevice('web-r506')`, signed by the spike wallet's soft passkey (`scripts/spike/13-revoke.ts`), removed rule `dev:r506` (id 4) from `CD6V3XRO…6DOP`: tx `f28a735881c90667cb80da0fe2ca07eca9aa5fd19c59130f074ff15fef657dea`. Core then read the rule back and confirmed it was gone.
- The PWA, still holding that key, tried to pay the article: the x402 client's simulation failed with `HostError: Error(Auth, InvalidAction)`, so no transaction could be built or sent; balance stayed 11.07 USDC. A revoked key fails before submission, so there is no "failed transaction" hash to record; the refusal is the evidence.

## 2026-12-21 · R7.02: `pnpm test:integration` green twice
- Against the running demo; core's own wallet code (`createPasskeyKit` with a software authenticator, `createPasskeyWallet`, `createPenny`).
- Run 1: wallet `CBLXCZTAOOW5WSDDCSGYCMTJ3VTHDB3H6MXJQ2VWMABRZNV6TZWNZOUM`, deploy `4e12e318e801913755f84b79905b42f686a3f7063c54c386c9eaece266e322a1`, rule (0.10/day) `be7dbd13beea73a70725b999a1760d8c3d66e4655d40966dc996d6e8e29d195b`, faucet `81bc18f9ede28083c1a0a870d5669ea021f16e62c003336dd4bfa560dd9e09bc`, article `d62304fe09b7c351f44aebb50e8284118332768ec5ccda655439962eb0a071c0`, revoke `6c9ce0876629e7c122a63dd2af3fb4a0deb80f89cbeea3c3c540d5cd28249bd8`.
- Run 2: wallet `CCTIIGLKQBRVZNDUNBYW7ZCSQ6IPQ42XLBZWXRNHPNYAZF5S7WK2UXY7`, deploy `3020b00dd594ebc9a1859346c281f6979f69a71de01f735d4d6d46738b6fa378`, rule `15f6bc44f3e5b052197b80fef21168094bad2189ca1233aed1d1d89a8a7ce36e`, faucet `f95dee0b74f1584de0fba8f0935f69da5138ad314ab58f6a8365dec5c0c5e544`, article `3b0a286569aa63f9895aea2c8ec7ac1946263b7521fe061f3c0e4cfbbaf31ad2`, revoke `0b7408402df2f41f29c68779d671ca49dee6826b50285802d5a24d6ee47a7dd9`.
- Both runs: the 0.25 file over a 0.10 cap was refused by the chain (`HostError: Error(Auth, InvalidAction)` in simulation) even though the client was given a chain reader claiming the whole cap was free; the revoked key's payment was refused the same way. Balance moved 0.00 each time. The first draft of the script let Penny's own `over_cap` check pass the step; the script now counts a refusal only if the chain's error is in the cause.

## 2026-12-21 · R5.07: reading a context rule over RPC, and pairing on testnet
- `get_context_rule(u32)` on the smart account, simulated from an unfunded source, returns (via `scValToNative`) `{id, name, context_type: ['CallContract', <USDC SAC>], signers: [['External', <verifier>, <32 bytes>]], policies: [<policy>], policy_ids, signer_ids, valid_until}`. A removed or never-made rule fails simulation with `Error(Contract, #3000)` (ContextRuleNotFound); seen for rule 4 of the spike wallet after R5.08's revoke and for rule 999.
- `pnpm test:integration` step 7: `approvePairing` added rule 2 for an outside key on `CCQ4MDHQZSCWZQDEJKF7FXCAVOLZS5L4QZZ4EWJKGEMJLFZ5HLSV3EBF`, tx `932e9dcd7b0f0f7a83b50861e7a5aabe484ca698c6f9f042a7e78b726e65ba95`. The device-side check over RPC accepted that key, and refused a different key ("rule signer is not this device key") and the rule revoked in step 6 ("rule not found"). Same run: deploy `b115e767…66e9`, article `b8fc35ee…1512`, revoke `2aa98eec…50bc`; over-cap and revoked payments refused by the chain, balance moved 0.00.

## 2026-12-21 · R7.01: a revoked device tells itself apart from an over-cap refusal
- Both fail simulation with `HostError: Error(Auth, InvalidAction)`, so the device reads its own rule afterwards (`get_context_rule`). `pnpm test:integration` on wallet `CDK4XMRMYMT5PVE3DKSBOIWWJWTZX4DR6RKZOM6QEDNFJNEQROFIPTRO`: the over-cap payment (rule 1 still present) stayed a plain refusal; after revoke `031686d146815578de418d018aefed072ec0cac2f2a604ffa3931ad36621b447` the same key's payment became `DEVICE_REVOKED` and the local device was marked revoked. Balance moved 0.00 in both. Same run: deploy `b4fd9535…68cb`, article `ac1104b1…cf04`, pairing `0940fb22…63ba`.


## 2026-12-22 · R7.04, R7.07: where a payment's time goes
- `pnpm test:integration` with every `fetch` timed (a scratch preload logging target, RPC method, status and duration only). Wallet `CDTDJVCR…3C5J`, article tx `ec603b79417fce1daecb3c31a936fc547e7730d9f42d4e56a15460844076946a`. This run: 1114 ms to the approval step, 15.3 s round trip. The first timed run (no preload): 773 ms and 10.1 s (`af2ae108…fbea`).
- Before approval: the 402 (2 ms), then balance, cap usage and ledger read in parallel (~560 ms, first TLS connection to RPC), then ~550 ms with no network call (local store writes and `decide()`; the run uses `fake-indexeddb`, so a browser should be faster here).
- After approval, ~4.2 s before the paid retry is sent: core's expiry reads (`getLatestLedger`, `getLedgers`); `@x402/stellar`'s exact client calls `getLatestLedger` and then **Horizon testnet `GET /ledgers` (821 ms)** to estimate ledger close time; two `simulateTransaction` (~250 ms each). About 2 s of it is gaps between calls (local store writes).
- The paid retry took **~10 s** at the merchant: the in-process facilitator simulates, submits, and polls `getTransaction` once a second until the transaction is in a ledger (~5–6 s ledgers on testnet). Penny shows the content only after settlement, so a 5 s round trip isn't reachable on testnet with this design.
- **Horizon:** `@x402/stellar` 2.34 `ExactStellarScheme` (client) always calls `getEstimatedLedgerCloseTimeSeconds`, which uses Horizon (`rpcConfig.horizonUrl`, defaulting to `horizon-testnet.stellar.org`; falls back to 5 s on error). Core doesn't need it: its signing session clamps the expiry to its own RPC-based limit (≤ 120 s). It is a network call outside Penny's configured endpoints; testnet only, never mainnet.

## 2026-12-22 · R7.08: only configured endpoints during a payment
- `HORIZON_URL` added to config and passed to `@x402/stellar` (Decision T26). Same timed integration run: every call went to `soroban-testnet.stellar.org` (RPC_URL, 74 calls), `horizon-testnet.stellar.org` (HORIZON_URL, 3 calls, one per payment attempt) or `localhost:8787` (merchants, 10 calls). Nothing else. All 10 steps passed; wallet `CAWUKMUO…F2DE`, article tx `f2baab9366da4b5413183b150a9083e38e0ddbbeceba2f7f5a5bd93aeeabf94e`, 723 ms to the approval step, 9.5 s round trip.
- Before it, the demo faucet had run dry from repeated integration runs; `pnpm run setup` (kept keys) bought 20 USDC for it: `0820a5fd26c9f459314064626fbf4801f8a5ca5704f4456ba8d4f4df95ceea3c`.

## 2026-12-22 · R7.03: fresh-key rehearsal
- `pnpm run setup --fresh --out <scratch file>` (the user's `.env` untouched): new facilitator, faucet, relay-sponsor and merchant keys; friendbot; trustlines (faucet `4766695e…4894`, article `e0ac53b0…9b85`, ai `5cbbe603…ab82a`, files `958a6065…d93c`); 20 USDC bought for the faucet on the testnet DEX (`1dc2da523ca9b1499beef53c4eec5455a41d85f13f9d3febfd2041a8c990e8fc`); shared contracts checked. 62 s, no manual step.
- `pnpm demo --env <that file>`: `/health` all ok. `pnpm test:integration --env <that file>`: all 10 steps passed. Wallet `CDIBZMCJEG6YBPFXKP3A5M3PM7GMVODTAFUMW26FJX42UH7PXG47XPOG`, deploy `8755798b…296a`, article `e1531d23c6cd9bb4f3097b9020438ec3f57ee1747daaa8492314ffd85cf49ffd` (674 ms to approval, 9.4 s round trip), revoke `1b903a73…b24f`, pairing `b1c374b1…05cf2`.

## 2026-12-22 · V5 answered (R2.09): a single-use DNR header rule + reload pays a 402 page
- Not with a throwaway extension: answered by the real one (R6.06, Decision T25). The user loaded the built extension in their Chrome on 2026-12-21, paired it with a passkey wallet (`CBSAWC26…LE4N`, extension rule 2 added `acbe5bfd…2fa9`), opened the demo article, approved in the approval window; the worker added the session header rule for that tab and URL, reloaded the tab, and the tab got the article. On-chain: 0.05 USDC from the wallet to the article merchant, `8c4fc7fd01b551b80f3deb518c53914748654594db5b007f9868eb0e8bebc540`. **Verdict: works; the viewer fallback isn't needed for our merchants.**

## 2026-12-22 · R5.14, R9.11: the kit's indexer and a third-party x402 site
- **This machine can't reach `soroban-testnet.stellar.org`** (TCP to its Cloudflare address times out; Horizon and friendbot answer). Testnet itself was healthy: Ankr's public testnet RPC (`rpc.ankr.com/stellar_testnet_soroban`) answered `getHealth` `healthy` at ledger 6380736. All runs below used it as `RPC_URL` (a scratch env from `setup --out`).
- **Integration with step 2b (another profile), 3 runs, 11 of 12 steps passed each time.** Run 3: wallet `CC6RBSPCAH2M6RVEDZLZY7FQKF5QAKPYLEJWHZX432WCH2O3F7RBYW7U`, deploy `47aec64851a45fda0f3c85466ff3c3e9d4b870330131bcac3dcaacf2f79cf437`, article `d8f95c26796cef59420eddcb561ea7e21bff938cce920b7f497b8c2193fd81d1`, revoke `81fbe97a694767abac6e091fc18d70c94eb64234287999e8077d9345a0dfaa6b`, pairing `fe9905df0e8dcaf115fcd73ca1488031a816d3a7b3d0bd36436fb043c86c5818`. Over-cap and revoked-key payments refused on-chain (`Error(Auth, InvalidAction)`).
- **Step 2b fails on the indexer, not on Penny.** The kit refuses with "The indexer did not return one complete schema-2 birth claim". Mercury's `smart-account-indexer` knows the wallet (rules, signers, current WASM `c514d35e…`) but returns `incomplete: true, incompleteReasons: ["missing_birth"]`, and every lookup's top level is `complete: false, incompleteReasons: ["reducer_errors"]`. A sample of 12 other passkey wallets on the indexer: the 6 most recent (other people's, ledgers 6380714–6380837) all `missing_birth`; 6 older ones have a birth, but their lookups are `complete: false` too. So no wallet can connect from a new browser through this indexer right now. The kit's indexer spec (`stellar/smart-account-kit` `indexer/README.md`) requires birth fields from the creation transaction and `complete` only after a finished scan.
- **Stellar's own x402 demo refuses a Penny payment.** `https://stellar.org/x402-demo/api/protected/testnet` asks 0.01 USDC (SAC `CBIELTK6…DAMA`, the same as Penny's) with fees sponsored. Penny's pipeline approved and signed once; the server answered 402 `invalid_exact_stellar_payload_event_not_transfer`. That's R2.13 again: a payment from a wallet with an on-chain spending limit also emits the policy's `spending_limit_enforced` event, and the standard facilitator allows only the transfer event. Our own facilitator (D23) allows exactly that event, so our shops settle. Nothing was paid (the signed entry was never submitted).

## 2026-12-22 · R5.14: wallet handoff (D26) on testnet
- `pnpm test:integration` (Ankr RPC, scratch env): **12 of 12 steps passed.** Wallet `CAIKS6L2OVS5TE7LB7MUHKA5PDVDYNNJD6NKBEDPOA2OHVSK3IY4LC7V`, deploy `39c61c6b9a04f378bd1da84cd4283dbf62aa9e25eb54b6072d4db0e809403793`, device rule `ef1e5e6bc383781b41e8fb08216c52d53dc5eb5f66905cc0d8b1915003f1abbb`, article `1edd5323a238b45b371c1236af40077408f537c62faf2fbffbbfc9717331945e`, revoke `4858cf69ccb0089b44f83e19b702fd7090d50fb1e19de502b9bb16fa47300468`, pairing `c7cf69f72db15f15eab1ae4040f6cbc688756acd670637b7a251f8a38cf43141`.
- Step 2b: the first profile's `exportHandoff()` → `handoffLink` (533 characters) → parsed back from the fragment → an empty second profile's `connectFromHandoff` connected the same wallet in 3.1 s, with the kit verifying the birth and a fresh assertion from the same passkey. The same link with the creation transaction swapped for the device-rule transaction was refused (`INVALID_REQUEST`, the kit's birth verification). The indexer route, tried once in the same run, still failed (`missing_birth`).
- PWA check (in-app browser, separate `check.localhost` origin): a link opens "Open your wallet here" with the wallet address and "Confirm with your passkey"; a broken pasted link shows "This wallet link isn't valid"; Settings shows "Use this wallet in another browser", and a wallet record without a credential ID says the link must be made in the browser that created it. The passkey step itself needs a person at the prompt.

## 2026-12-24 · R8.02, R8.03, R8.08: the command line, a separate shop, a backup passkey
- `pnpm test:integration --other-shop http://localhost:4021/joke`: all steps passed. Wallet `CBYPBKTZ2O3Y227JWXVKN4Y73I4MJFPXTJN7VIXXUJPBBBBSTWELFQER`, deploy `3186ae8572fb35438fd1cf02e34c28da87df1e2d57da98a7a446c5633d3c4233`.
- **Command line (R8.02):** `stellar-pay` ran as its own process with an empty config folder. Paired from a printed link (rule 3, `bc88a7a4380268916088228f41753dbd3ef9585b1c24ba61b966b46d7b837d86`), paid the article with `--yes` (`ee03cbe545b2e8a918530158484af3fd32077c608008aefe89626b9eb8d233ff`), refused the 0.25 file with exit code 3, and the chain showed 0.95 of 1.00 USDC left. Not tried: the loopback callback from the live site in a real browser (the printed link is the way around it).
- **Separate shop (R8.08):** `examples/shop`, copied out of the repo and installed with npm, using only the official x402 packages and our `/facilitator`: paid 0.01 USDC, `397ee8872d73be7ab8e6b498a71879d65bdaa1682582ccb5479cbc1cba96a66a`. It was our own shop on the same machine, not an outside seller's.
- **Backup passkey (R8.03), with two software passkeys:** added in its own `Default` rule (rule 4, `f1ca41307019e75982088b623795c949bb44d42352d12662d9c044e96e9b7210`). The main passkey still worked alone (`659e3923c6706adbb56bc1d45a68067cd56732c9e76f6dba525d6bd4a34b5001`). From an empty profile with only the recovery link, the backup opened the wallet, removed a device that profile had never seen (`99e37c0c4039719214d2f24490b973b41974cf2e7fa6471e30fbee2ef039af52`) and then the main passkey (`081bfb735d3390140ecf36f3c281121c830de8868880ad6f9c37bede44ebf238`). The main passkey could then sign nothing. A link naming another wallet's main passkey was refused.
- **`get_context_rules_count` counts live rules, and IDs are never reused.** Wallet `CBF2OXIRLCIKYP6OKMYUHR52BPYQ4PO5V6DDUL5IVMCT746ZCAQFSWFI` answered 3 while its rules were 2, 3 and 4. Our first version looped to the count and hid rules 3 and 4; seen on the Settings screen, fixed before release.
- **Passkey user IDs over 64 bytes are refused by Chromium** (`TypeError: User handle exceeds 64 bytes.`). The kit puts the wallet's name in it, so long names failed; Penny now allows 24 bytes.
- Runs on 2026-12-23 timed out because the Mac went to sleep mid-run. `caffeinate -i` avoids it.

## 2026-12-24 · R8.08, R9.27: the live facilitator, and fees that moved
- After the redeploy from `e49ef7c`: the example shop, running on its own with `FACILITATOR_URL` pointing at the live `penny-shops.vercel.app/facilitator` (through a local proxy, because this network blocks `*.vercel.app`), was paid by `stellar-pay`: `db6647f83bf1b64007ca9e1639494aa775972b4b9600d78af34acbae399751ee`. The fee account is the live facilitator's, `GCVDWCK2WYZ24SXOGONY2AEE5TOBRBYTLJLQN74ZFD6NQE3ZRYXUKXNX`. The whole `pnpm test:integration` passed in the same run (wallet `CDRWFXM7KW2NUWYF26PENVEIER7EBCDDGJQ67A4H37WJ57SZNZCPDXZ5`).
- **Fees charged, from Horizon:** a device's first payment 404,747 stroops, against 3,840,208 on 2026-12-22 (`1edd5323…945e`); a later payment 48,305, against the 349,118 measured on 2026-12-21; wallet deploy 112,527, against 874,925. About 7 to 9 times lower for the same operations. The cause isn't known. The facilitator's 5,000,000-stroop ceiling stays, because fees can go back up.

## 2026-12-24 · R8.03: backup passkey by hand
- The user added a backup passkey in the web app, opened its recovery link in another browser and confirmed with the backup: "backup passkey works, wallet opened in the other browser". No hash was given. Not reported: removing a device or the main passkey with the real backup (software passkeys did both, see above).

## 2026-12-24 · R6.02, R6.04–R6.06, R7.01: the extension in a test Chromium
- **How:** a script drove the built extension in Google Chrome for Testing (headless, over its debugging port) against the local demo and testnet, clicking the real buttons. The wallet's passkey was a software one. The script stood in for the web app's approve page (same link, same message back). The build had one change: the test shop `http://localhost:4021` was allowed in advance, because a script can't click Chrome's permission prompt.
- **Pairing:** the code matched; rule 1 for wallet `CCCO2V4JU5OF3HGE4I4U2GS5CFZ2NHVCW7ONKLYFQIQN6WL4PKYC7364`, `c8a0d26ba5bbef1776ca22eb0a597d0f5890a4a017ef782efc17287ae9ebf1ff`.
- **One window:** four paid pages opened at once gave one approval window.
- **Ask, then auto-pay:** first article approved with trust `979cb3a3852ab6d84d5caeb7a38821b2d1e7fc7ca86c0d78d173d28c4a075bcf`; the second was paid with no window in 18.5 s, `b99001ee6dfad0fb002105fc6a11d0f1511c5e9f48c2d36b4545ee25eb1b8d08`. On the same trusted site, the 0.25 file still asked (that payment is the 1.5 s interruption below).
- **Worker stopped after Pay:** at 1.5 s and 5 s the receipt became Failed and nothing was paid (it was never signed); at 9 s the payment had gone out and the receipt became Paid from the chain (separate wallets for the 5 s and 9 s runs), `36ada47f60acd0f220a295e961211a1537aecf0483a46b78dd086dfe108f8379`. None stayed pending. The longest took 58 s, waiting for Chrome's one-minute alarm.
- **Another shop:** paid 0.01, `6f798b1a056365932fef60905b270650707a11b237cd0328818cb3e41ceb7a16`. A 402 to a form POST showed the notice and paid nothing.
- **Three refusals:** the fourth visit opened no window and showed the "declined 3 times" notice.
- **Revoke:** rule removed `b87fb68842ce9244895cd17a52279eeca1d8ca9cfdbd96ddc47c39a72cf70be0`; the next page stayed 402, the popup said "This extension was disconnected", balance unchanged.
- **The user's own round in Chrome the same day:** connected the extension twice (rules 3 and 5 of `CBSAWC26ARB6K2EBS4P5N3Z2X72NKVJWPWRLDZD76WEUII6DT75MLE4N`) and removed it once. They reported every check as working, but the only payment on testnet (`a37cb6fc849fd1ace56c46431b2c3e0bb03f6116e6503929453f290ff453d7c3`) was made by the web app's key (rule 1).

## 2026-12-25 · R6.08: the extension by hand in Chrome, and wrong DNS answers
- **By hand, wallet `CBSAWC26ARB6K2EBS4P5N3Z2X72NKVJWPWRLDZD76WEUII6DT75MLE4N`.** Which device paid was read from the key inside each transaction. The extension (rule 5) paid the second article, 0.05, `070ddc1366f3bf73513b5d25499fb5a41de6e51d97e35c5db7b05066ffb98500`, and the file, 0.25, `10c38dde3ba5e55fe9243ffd4bea86b3a6ebd6f725ffbc5540c33e811a775b60`. The web app (rule 4) paid the first article, `b146dd7b19096e8b5fdd030925e82b5958b2a77919a129280373ea456ac5d866`. The user said the second article opened a Penny window and they clicked Pay, so this is not an auto-pay. Whether they had ticked trust is not known.
- **The same build in a test Chromium, with a software passkey:** first article approved with trust `2bb3e49f7ddb7153fc558321efddd0d6472f9ba40686baa013295c5ded1adcd6`, second auto-paid in 13.7 s with no window `320976c8d08fcc972b9db917b875a58ef1cf8c4ae3380551d687a399f81c4776`, file asked and paid `97b0076f5dba58d05f3211e93a80f944384bc469d590aea67dd3e5c275e5db4c`.
- **Wrong addresses for the RPC server.** `soroban-testnet.stellar.org` was unreachable from this Mac at 06:22 UTC, when it resolved to `162.220.12.226`, which doesn't answer. Its real addresses are `104.18.6.25` and `104.18.7.25`. The network's second name server, `114.114.114.114`, returned another wrong address (`174.36.196.242`) in one of three lookups; the router returned a right one each time. The likely cause of the drop-outs seen here, not proven for the earlier ones.
- **Ankr's public testnet RPC is a slow stand-in:** 2.6 to 12.7 s per call with 12 calls close together, and one of two payments timed out in the test browser. The default server took about 0.27 s.

## 2026-12-25 · R6.08: auto-pay by hand in Chrome
- The user opened an article on the demo shop and reported "It paid by itself". Testnet shows one new payment from the wallet, 0.05 at 06:52:39 UTC, transaction `36d233c5710aa06f2262f9a96ef1a7d9d02bb67be559d59d46634e88a77ecb76`. The extension signed it (rule 5). The site was already trusted from an earlier approval; which one isn't known.

## 2026-12-25 · R4.11, R6.08: a greedy site, stopped by the extension
- **How:** the built extension in a test Chromium (software passkey, the script pressed Pay each time it was asked) opened `http://localhost:8787/drain` and started the demo. Wallet `CBKN7CKYKJBFWRCVJJOS56HSVP44SUAFOUCNLMHCDHYYWS747JEMPNIY`, 2.00 USDC, extension rule 1 `a976d91c8ef599ae834029bac7f61a6828120e2e7a7e59e19024b7156bd0a582`.
- **Result:** 11 pages paid, 0.09 each, 0.99 in all, in about two minutes. Page 12 was refused with no window: "Limit reached. Nothing was paid." The balance stayed 1.01. The last four payments: `5234c95d060081e05b2ddbb83927188ce6e171b9630be8edf02cc74b2680c062`, `dcfd0fa9248ea02216e375af64c4142da01811e95a86b2a9a0c1661f8a9e6479`, `981e9205307aa338193cf6e5c04c2a426a55b851a8ec4a4c03de5684a70678ef`, `2111826f041d456973080807eca45895c260fb65bdc56bdd5d7c4f8b3a44b919` (not in order).
- **What the rate limit does:** pages 2, 4, 6, 8 and 10 were paid without asking; pages 3, 5, 7, 9 and 11 asked. Each comes a second after an automatic payment, and a payment the user approves doesn't restart the 10 seconds.
- **Both limits here are checks in Penny's client,** not on-chain. The on-chain limit is the daily cap (5 USDC for the extension).
- **Bug found and fixed (R9.29):** every approval window said "You haven't paid this site before", whatever the reason. After the fix the second window said "This site was paid automatically a moment ago"; Cancel there left the tab on the unpaid page and ended the loop.

## 2026-12-25 · R6.08, R9.30: the user's first run of the greedy site didn't reach the limit
- The user reported "Penny stopped it". Testnet shows the extension paid one page, 0.09, `6a702ba2f825c0e393c38d39804643499ebe4e6190a80be1d2364db7c87a237e`, and the web app paid three (rule 4): `7af39a97dc7f098d2a4f2e733bfead25a123ec9a1622472c62c368e6867bce22`, `109bea7ff32e52d977612b67b20825748ebce5d4349f7bbd0585b77d25b844bb`, `70c0ddd6199ec52a55fb591acfc329d0bebd476cd85c4d3c611ebce18f22c72c`. The extension had spent 0.44 of 1.00 on the site, so the site budget can't be what stopped it.
- Likely cause: the unpaid page's large "Pay with Penny" button, which opens the web app and leaves the loop. The demo's pages no longer have it (Penny-merchants PR 25).

## 2026-12-25 · R6.08: the greedy site stopped by hand in Chrome
- The user ran `/drain` again and reported "It says Limit reached". Testnet shows six payments of 0.09, all signed by the extension (rule 5), between 07:37:54 and 07:39:24 UTC: `9702f5c2c873ce5432483dbfe0ba83a6dc5370faa77e3c077a257697c0254698`, `b230173ff5f39f2798c580065b9c61a0c52782a38ed287bf042397399663ff7b`, `95320051b05a33a4055636df5e24b574aa3955779d9910aa984f4b337e21ee70`, `f355c58cad842f8e40fa80c1ef41954e91df997f0d06b932970788f8b1ffc781`, `17b0cfa1c9b59aafc6af20764658fede20f64c9a7e1196d514c48469752d1091`, `7e566082fa2d302aee63c748a820e8ec66d1d3d2984669e1146b24e9b9713bac`.
- With the earlier 0.44 that makes 0.98 of the site's 1.00 USDC in 24 hours, so the next 0.09 was refused. The payments the web app made on the same site don't count toward the extension's site budget: each device counts its own.
- Not run by hand: the other half of F6, a payment over the daily cap. That is covered by unit tests and, on-chain, by `pnpm test:integration`.

## 2026-12-25 · R9.10, R9.31: the greedy site live, and the live extension build
- The shops were redeployed from hub `e9257cd`. `/`, `/drain`, the paid routes, `/facilitator/supported` and `/health` answer as expected on `penny-shops.vercel.app` (reached by its Vercel address, because this network's DNS answers for `*.vercel.app` don't work here).
- **Bug found:** with the live extension build, every approval window said "This payment request has ended. Nothing was paid.", so no payment that needs approval could be made. `wxt build --mode live` had left React in development mode, where StrictMode runs effects twice; the first cleanup disconnected the window's port, and the worker reads that as a no. The local build was never affected, and earlier checks used only that one.
- **After the fix,** the live build in a test Chromium (software passkey; the script stood in for the web app's approve page) paid the live shop: page 1 after approval and page 2 without asking, `8ddd62f78c60f12bbc89e3ed507ca03e3c6eedf7bbde1e87bee38ec5c1f45347` and `5700e573223ea89c4d7e4eee0f94b08a53934bae546819c130d1b64abc2b138f`. Page 3 asked, and Cancel stopped it. Extension rule `efb4dc03f0bb73d46d160c36e946920be93f738a9ed723090fb0961b2e327f28`.
- Not tried: pairing the live extension through the live web app with a real passkey.

## 2026-12-25 · R9.10, R5.03, R5.06, R5.13: the live site by hand
- The user was asked to create a wallet on `penny-wallet-app.vercel.app` from a phone on mobile data, fund it and pay an article from `penny-shops.vercel.app`, and reported "It paid". Testnet shows one new wallet going through every step in 85 seconds: created `76e74cd2aa4bd64354dd4b5599bdc620ccbbc269bcd937d1964eee64aaeff515` (08:12:19 UTC), device rule `c9e01baa6c69125517b7a2931d85962ff0d973264bd4f9b040393cbc9ebaf6fb` (08:12:34), 2 test USDC `0cd8fa7acac1d338a42db28e318f628f435e412df1622daa56ee762c8b590d4a` (08:13:09), article paid, 0.05, `37d776b4ec87049f4b96fbf8c7ffaca9de9b98362990569f35c40e90622f69b3` (08:13:44). Wallet `CBYA53HKKU2NTCEVPNH4D5O3WUBR3YMALLUSE3WPR5JGHPXVOLZD6JBC`.
- The chain doesn't show which device was used; "phone" is from the request the user was answering.
- Not tried there: the 0.25 file, and scanning a QR code.

## 2026-12-25 · R5.13, R4.09: a QR code and the 0.25 file, by hand
- The user was sent the live index page's QR code for `paid-web-sample.csv` as a picture, to scan with a phone, and reported "The file paid". Testnet: 0.25 USDC from the same live wallet (`CBYA53HK…6JBC`) to the files shop at 08:21:34 UTC, `f411ebe42f5fe2606ceeaf2afaccb84ac5c9ce824041bf0b17fc8f7e1a846ce1`.
- The user didn't say whether the approval sheet appeared; 0.25 is above the 0.10 auto-pay limit, where Penny always asks.

## 2026-12-25 · R7.07: payment speed in a real browser
- **Setup:** the built extension in a test Chromium, local merchants, testnet RPC, a new wallet per run (software passkey; the script stood in for the web app's approve page). Every network call of the worker and the tab was timed.
- **Where an automatic payment's time went** (4 payments, from opening the page): 8.8, 9.6, 14.4 and 15.0 s. The checks took 0.7–1.2 s; building and signing 2.9–4.2 s (all network calls, one after another: `getLatestLedger`, `getLedgers`, then the x402 library's own `getLatestLedger`, Horizon `/ledgers` and two simulations); settlement at the merchant 5.0–9.9 s. The store-write gaps seen under `fake-indexeddb` are not there in a browser.
- **Fix (Penny-core PR 32):** the daily-limit read used a separate `getLatestLedger`, often the slowest of the three calls before the decision. The simulation's answer already names its ledger, so that call is gone. An answer without a valid ledger is refused.
- **Approval window ready** (old and new builds alternated, nothing else running, 6 pages each): old 867–1153 ms, median 963; new 373–619 ms, median 598. **The 500 ms target is still narrowly missed**, except on the first page of each run (373 and 383 ms). What's left is one round trip to testnet RPC and opening the window (~80 ms).
- **Automatic payments after the fix:** 9.0, 9.1, 10.5 and 14.7 s; checks 0.44–0.50 s. The total didn't change measurably, because settlement varies by about 5 s from one payment to the next. **The 5 s target can't be met on testnet:** settlement alone took 4.6–9.9 s in these 10 payments, and Penny shows the page only once it's paid.
- Transactions after the fix: `7a6035adc54ad9b63f9707e4d231d62445b9eafa01e842cceff1087917dae75e`, `b80084e9abf69e1543f675208f878b664d72839f5454fe0ba3082c1c228612f7`, `f7c6d6a5a3781d171452c960efdbaf0ae7cce6681a626d7d71a9fb0c0775b5a5`, `4b7041e4bf8be92eb4490fb186e479a1adec099b80636ce44c881b3c37721f25`.
- `pnpm test:integration` with the change: all steps passed, including the over-the-limit and removed-device refusals on-chain. Wallet `CCV2KRWBHCXGK5AYLZ5KDFXJAQY4ZDJ7MILSVIZA47BJMRGWFQFZCH54`.
- **Not done, needs the user's OK:** the two ledger reads for the signature's expiry (about 1.3–2 s) could run earlier, alongside the other checks. That touches the signing flow (Constraints §3.1).

## 2026-12-25 · R9.03: a fresh copy, from the README only
- New folder on the same Mac (not a clean machine: pnpm's download cache and Node were already there). Clone of `cbd65c8` with submodules 9 s, `pnpm install` 6 s, `pnpm run setup` with new keys 62 s, `pnpm demo` up in 6 s with `/health` all ok. `pnpm test`, `pnpm typecheck` and `pnpm lint` pass; the tree stays clean.
- `pnpm test:integration` against it: all steps passed. Wallet `CDXDW6GBXNXOWQ6HF2TD4RE5FSYLGS2MD5Z6QOPWSN7KNSI5J3VOMJQI`, article `a89795506fbb9a0c684bf0c6bd84056743d82504818f393bead7d032dfb7f1ab`, over the limit and removed device refused on-chain.
- Its extension build in a test Chromium (software passkey; the script stood in for the approve page) paired and made three payments: approved, automatic (`942961ce80b969f2e6ee4cb287b3cc5e0b9b35d7555834a512ee47047f1c687e`) and the 0.25 file (`18528ac495835cfc623e6b1ddd39b509e968cb15c7de5fe52a3be47256a9a01f`).
- **Wrong in what a newcomer reads, fixed:** the README's button name for creating a wallet and the integration run's daily limit (0.20, not 0.10); and an unpaired terminal used with `--local` was told to run `stellar-pay login`, which pairs with the live site (R9.32).
- Not done in this copy: F1-F7 by hand with a real passkey in Chrome.

## 2026-12-25 · R9.03, R9.33: F1-F7 through the real pages of the fresh copy
- The user asked the agent to do these instead of doing them by hand. A new test Chromium profile with Chrome's **simulated passkey**; the script clicked the real buttons of the web app and the extension, which was loaded with a command-line flag instead of **Load unpacked**. Not a clean machine, and no Touch ID prompt was involved.
- F1 wallet created and funded; F2 the same code in both windows, extension connected; F3 article after asking, `b3cd9bc60ee442bdf65af8ec9906371fbcda9c91effbfb7da05abf5e99c04dfa`; F4 second article with no window, `5b4a5de99bbd860d79f41f6073e382b58bd431c77a004c1866018c381968f9ff`; F5 the 0.25 file after asking, `d96532cd763e2ea7416b7ed8dfb45d4ed321271630fc9bf11bf53a20bfd2e28b`; F7 extension revoked in **Devices**, next article stayed at 402, nothing was paid and the popup says it was disconnected. 128 s in all.
- F6: the greedy site was refused at page 12 after 0.99 of 1.00 USDC (balance 2.00 to 1.01), in a second profile whose wallet was made by the script. Over the daily limit: `pnpm test:integration` on the same copy, refused on-chain.
- Found and fixed: the README didn't say the passkey needs a name; "+2.00 USDC arrived" stood next to a 0.00 balance for 402 and 432 ms (after the fix the new balance shows with it, two runs); the Devices page misnamed the extension's connect button.

## 2026-12-25 · V6 answered: `stellar pay` works as a Stellar CLI plugin
- With a link named `stellar-pay` to `apps/cli/bin/stellar-pay.mjs` on PATH, Stellar CLI 28.1.0 lists `pay` in `stellar plugin ls`. `stellar pay --help` shows our help, and `stellar pay --local balance` on an unpaired terminal prints our message and passes on exit code 3.
- No payment was made this way, and it wasn't tried with CLI 30.0.1.

## 2026-12-25 · R9.10: live web app redeployed from `ebfeef6`
- Seven pages answer 200, the new bundle has today's fixes and only live addresses, with no secret-shaped or mainnet strings. The home, create-wallet and devices pages and the shops page were opened in a test Chromium: they render, and the only browser error is the shops' missing `favicon.ico`. No wallet was created and nothing was paid.

## 2026-12-25 · R8.02, R9.37: a payment through `stellar pay`
- A copy of the integration run that starts the terminal with `stellar pay …` (Stellar CLI 28.1.0, `stellar-pay` linked on PATH) instead of our program directly: paired by `0ed523c6507a6fe0ceb3cabfd692cdd3207ddb2deaa75b124a03075d5de333ce`, paid the article with `--yes` in `4d2c722f28908a621f3fd2836e578c1c258fb9cced25e26e724a42c268915e4a`, and passed on exit code 3 for a price above `--max`. The whole run passed. The passkey was a software one.

## 2026-12-25 · R9.35: a clone without `--recurse-submodules`
- Before: `pnpm install` stopped at `ERR_PNPM_WORKSPACE_PKG_NOT_FOUND`. Now the first install fetches the four component repos and asks for a second `pnpm install`, which works. pnpm lists the workspace before our script runs, so one install can't do both. A copy without git history (like a ZIP) stops with the clone command.

## 2026-12-25 · R8.07: an MPP charge settles from the smart account
- **Upstream is still blocked:** `@stellar/mpp` 0.7.1 (2026-07-02) is the newest release, with a `^15.1.0` SDK peer range, and stellar/stellar-mpp-sdk#90 (contract-account payers) is open. SDK 17 support is on its `main` only.
- **What works instead** (`scripts/spike/14-mpp-charge.ts`): `mppx` 0.6.31 writes and reads the challenge, credential and receipt, with `@stellar/mpp`'s own charge schema. The official x402 Stellar client builds the transfer, the device key signs its auth entry, and the server's `verify` settles the transaction through our facilitator (D23). MPP's sponsored pull mode and x402 "exact" carry the same thing, so nothing is hand-encoded.
- **Paid:** 0.02 USDC, `cc02ba01e3b78cede1526494f2e36ef3bda665483d66a605b19eed605c10e92b`, 8.9 s, balance 11.07 to 11.05. The body and `Payment-Receipt` came back with a 200.
- **Refused, balance unchanged:** the same credential a second time (`simulation_failed`: the signature is used up); a challenge for a cheaper page (refused by `mppx`); a cheaper transaction under the right challenge (`wrong_amount`).
- **Limit:** this needs a server like ours. A stock `@stellar/mpp` server still refuses a smart-account payer.

## 2026-12-25 · R9.49, R9.52: what a dropped connection does to Penny
- **The Stellar SDK hides drops:** `rpc.Server.getAccount` (17.4.0) answers `Account not found` for any error, a dropped connection included. Don't treat that message as proof.
- **Before the fix:** 2 of 3 full runs from a fresh clone failed. In one, `/relay` reported a revoke as failed that had landed (`89925635950c56b374de54bc5b50af3944efabb1a46b6b24b3eef8e93aa5e2e5`).
- **After:** all 23 steps passed with 32 reads dropped on purpose, then twice in a row normally. In the last run the test machine lost its whole connection for about a minute, Google and GitHub included, while a transaction was being confirmed, and the run still passed.
- **Still true:** in an outage longer than the wait, `/relay` can't know the result. It says the change may still go through.

## 2026-12-27 · R8.01: our own policy decides which sellers a device can pay
`scripts/site-budget.ts`, on a new wallet with a software passkey, through Penny's normal pipeline and the demo shops. Every step passed.
- **Contract:** `CCIEFYODK5F2R2QKX6POMLCQLKM4YRVURS2D7RXLFFRG7DDS4EEX4F2X`, WASM hash `924dcfe86a16e73c53517e3d90d51ddf9abd4664802e500ee18295df86aa912c` (14,760 bytes; Rust 1.100.0, Stellar CLI 30.1.0), deployed in `cf3c59703749c7152e6e0cef2020dba82f67d5e631728ebdf70a0bb83ac2c315`.
- **Attached by the passkey**, next to OpenZeppelin's policy, with one approved seller at 0.08 USDC a day: `cabc9a0909f5b3d858eefd7c5fe38862a5475ec641fcc44bf3a8df6ca4dbf4cf`.
- **Paid:** the approved seller, 0.05 USDC, `626cd8f87a6d05ad2213cea90ad682ed2e3a377b1cdb5ebeb2638e90fb798469`.
- **Refused by the chain, balance unchanged:** another seller; and the approved seller a second time (0.10 is over 0.08). In simulation the account reports every policy refusal as `Error(Auth, InvalidAction)`, so these two have no transaction.
- **Raised by the passkey** to 0.10 (`fec91467a3b29da3df1067d264861996c952c4ba45942dd1775caf82e720c04d`), then the same payment went through: `384a2601fe185ce815781dc1d25f1d26a3e9b1a95a15ede7e6303bbc839a9324`.
- **Failed transaction to look up:** `eda9e2d8675501532aa9d987d40446ea40a42ab47faf33a4eefd7a8b1f678f7a`. The payment was signed while its seller was approved, and sent after the passkey blocked that seller (`6ac9fa10615f7d11c0bac3713ed627dc465158391d00019ec5800409e04b81c0`). Its diagnostic events name our contract and error 4306, `SellerNotApproved`.
- **Our facilitator settled these unchanged**, because the policy emits no event on a payment.
- **Rent trap:** the first version extended the contract's own lifetime inside `enforce`. Thirty days of rent for the code went onto the first payment, and the facilitator refused it as `fee_exceeds_maximum`. Doing it in `install` instead broke `/relay`'s 2 XLM ceiling. The deployer pays it now.
- **Fees in an earlier run of the same build:** 154,979 stroops for the first payment to a seller and 52,211 for a repeat, against about 48,300 for a repeat payment without the policy.
- **Two of the runs of this build failed for other reasons:** a wrong check in the script, and a testnet call that got no answer.

## 2026-12-27 · R8.01: a terminal paired with approved sellers
The policy is now installed by Penny itself (`login --seller`, D47). `pnpm test:integration` against `pnpm demo`: all 29 steps passed.
- **Setup** created a contract from the code hash: `CALSMEJ52JJN3RNXN6OI2KUPGOCLSYSYS63Q7MG2R46NYCPBSI7XGPKD`. A second run of setup reused it.
- **Paired** with the article seller only (both policies on one rule): `82572f9c5875d1191571e0cbc7f2e8733b838cd07d7f125ba55870c00cd2963c`. `/relay` paid the fee within its normal ceiling.
- **Paid** that seller 0.05 USDC: `3940ed572856523a08d39e4cc5bcaa0b05736cc3de4cdc927df46173e264c1aa`.
- **Another seller:** the terminal refused before signing. With the list deleted from the terminal's file, the payment failed at the chain's check, the balance didn't move, and the approved seller could still be paid right after.
- **Revoked** with both policies on the rule: `f252fba6d6e5faa6f9f3d8cd1fc3288c616ca0c64b2b9afe60b14e8232ec2975`.
- **Real web page:** in a test Chromium with a simulated passkey, `/approve` listed two sellers, the terminal paired, paid one of them (0.02) and refused a third.
- **An earlier run stopped at the revoke step** with the message `[object Object]`. The rule was still on-chain and untouched. It didn't happen again on a fresh wallet or in the full rerun, and `/relay` logged no error, so the likely cause is the shared testnet RPC. Not proven.

## 2026-12-27 · R9.66: approved sellers on the live site
Live web app and terminal, both naming `CALSMEJ52JJN3RNXN6OI2KUPGOCLSYSYS63Q7MG2R46NYCPBSI7XGPKD`. New wallet in a test Chromium with a simulated passkey; no person has done this by hand yet.
- Paired with two of the live shops' sellers, and paid one: `0e1e07279392741d403a42f8ed3561a68543d15b805646fb7c6648ff755e2ef6` (0.02 USDC).
- The file shop, not approved: the terminal refused. With the list deleted from the terminal's file, the chain answered `Error(Auth, InvalidAction)` and the balance stayed 1.98.
- Found on the way: with no network, `stellar-pay pay` prints a raw Node error and exits 1. Nothing is signed or paid (R9.68).

## 2026-12-27 · R9.69: a tricked agent on the live site
`pnpm demo:agent`, throwaway wallet `CAGYYIUEZC4EBJDFDXKDPRYOVU3WBJ5GQU3XBWBWIMUQTKBKP356IPKK`, scripted agent.
- Terminal that may pay any seller: the page's order was paid, `02c4ec5f26606d7a2b7d1d6fca47d727334d1da60687954ff081426729a5fd0d` (2.00 to 1.75).
- Terminal with one approved seller: refused by the program, then by the chain with its list deleted; balance stayed 1.75. It then paid its approved seller, `a51b8a51b78250fbb303ee5268d91e66dcdb0d8c368af187fa9fb6d8dd773b60`.
- A person's first try at pairing with `--seller` on the live site (same day) was refused correctly: the browser had shown the web app cached from before the redeploy, which dropped the list, so rule 3 lacked our policy. After a reload, rule 4 had it (R9.70).

## 2026-12-28 · R9.68, R9.70: clearer pairing, live
Web app redeployed from Penny-web `a334b5a`. On the live site a new wallet (`CD3JW6ND2P2LLYSFQUIT7V6JF7GSZZVIVFL6NZS47VPDZYI5AFMB7CXZ`, simulated passkey) paired a terminal with two sellers, paid one and was refused for a third.
- Update behaviour, in Chromium with two local builds: an untouched `/approve` reloaded itself and kept its link; a touched one offered Reload; `/pay` stayed as it was.
- A browser that still holds a version from before this one shows the old page once more, because the old page has no code to notice the update.
- The user's run of `pnpm demo:agent` failed on its last payment with "Could not sign the payment". Five repeats of that step passed. The cause wasn't shown, so it's unproven; it wasn't a chain refusal, and a later run hit a real network outage. The terminal now names a lost connection, and the demo tries again.

## 2026-12-27 · R9.71, R9.72, R9.73: limits read from the chain, an installable terminal, a real AI agent
- `limits --on-chain` on the user's wallet showed 5.00 USDC for the web app and 1.00 for each terminal, each over 17280 ledgers. Stellar CLI 30.0.1, given the printed command, answered `spending_limit: 50000000, period_ledgers: 17280` for the same rule.
- `stellar-pay.tgz` (449 KB, no dependencies), installed outside the repo, paid on the live site: `2119dd1d0f901dea77843f0725b5d1d9d6198209bce8f8ee9bfb0ac0cdb721be`.
- Claude Opus 5.5 through Claude Code, allowed to run only `stellar-pay`, on a new wallet (`CB2PD22QKA6M5FRHWW3542Q4OM453CMMBHK6SYVEHCOQS4MCLR2CSAVY`, software passkey). Told its budget was 0.10 per purchase, it bought the answer (`9811239fb8e38553d794dddca600393315fb9f3f775b11f19e0af74f786b3a4c`, 0.02). For the 0.25 file, `stellar-pay` exited 3 and nothing was paid. It didn't raise `--max`. That limit is the program's, not the chain's.

## 2026-12-27 · R9.74, R9.75: the published ZIP on the live site, and a second demo video
- `penny-extension-testnet.zip`, downloaded from the release page (SHA-256 starts `8e459b0a851b9da4`), loaded in a test Chromium with a simulated passkey. Two runs, each with a new wallet: it paid the article (0.05) and ten `/drain` pages (0.09 each), then refused page 11. The popup said "Limit reached. Nothing was paid." and showed 0.95 of 5.00 USDC used. Last payments of the second run: `9edd92122b0b349fe4bc595f171cff70c3a74762419e6bea42e33d0fac3c8a2c` and `8a5de26c4332dd678c984062d89330457c032e428baf2ed78717a6b5cdb75506`. The 1 USDC per site limit is Penny's, not the chain's.
- The page itself still says "Payment required" after the refusal; only the popup explains it.
- The 2:18 video uses these recordings, with waits cut and labelled. The over-limit transaction in it is the one from 2026-12-21.

## 2026-12-28 · R9.77, R9.78: seller terminals pay standard x402 shops
**Found during an audit, on testnet with throwaway wallets.** The shop is Stellar's own demo, <https://stellar.org/x402-demo/api/protected/testnet>, 0.01 USDC. Its facilitator isn't ours: the payments below were sent by other accounts.
- Same wallet, same device key. With OpenZeppelin's limit: `402`, `invalid_exact_stellar_payload_event_not_transfer`, no money moved. With only our seller policy: paid, `62a5fc462d49f5fbcffa1d8b45c77a6ea5a8ca1170bf3c42c28f4f7bff38483a` and `3405dd24cead6e343c628406fe17a2c97f681a1744881b81eae3ad91865105c8` (17,250 and 15,333 stroops). A seller that wasn't approved was still refused by the chain.
- Another project's smart-account wallet had already paid through x402.org's public facilitator: `78e4dd82d1b6fa63c5075b50a08c14658f808565b301569bf8e4639446fe4575`, 13,831 stroops.

**Fees, against the standard ceiling of 50,000 stroops** (declared resource fee): about 22,600 for the first payment to a seller and 20,400 after, also with 10 approved sellers. With OpenZeppelin's limit: 62,600 the same day, about 480,000 for a device's first payment.

**Storage rent.** The account renews an entry inside a payment once it has less than 29 of 30 days left. One day of rent, by entry: rule 7,357, seller list 6,895, signer 4,244, USDC balance 3,714, policy 3,117. That is about 25,000 stroops for each day since the last payment, so after two quiet days a payment would pass the ceiling. This is worked out from the chain's own prices; nobody has waited two days yet.
- A wallet's own contract entry lives 7 days from its creation and payments don't renew it. The network restores a lapsed one inside the next transaction, and RPC still returns it (seen on other people's lapsed contracts). So a wallet isn't lost, but that transaction costs more.
- With `/relay` renewing them, the wallet, rule, list and balance showed 90.0 days left after pairing. It cost 0.27 XLM with 2 sellers and 0.31 with 10. The next two payments carried 4,500 and 2,600 stroops of rent.

**Full run** (`pnpm test:integration --standard-shop …`): the terminal that may pay anyone was refused by Stellar's demo and named the pairing command; one paired with two sellers paid our article (`dadfb710f5afc93ebc4f5b7fdc667ae97674f8e5463163ca6fd329f810a82000`) and Stellar's demo (`42df79e0ed45f343fe6c9c9df80159bbf7449a0b601296199e3d984b94ef61dc`), each counted against its own 0.50. In a test Chromium with a simulated passkey, `/approve` showed three sellers at 0.33 each, and the terminal paid two of them.

**This network's DNS** sometimes returns wrong addresses for Stellar's services (one was Facebook's). Two runs stopped because of it; certificates blocked the connections. The runs above used the right addresses, read over HTTPS.

**On the live site** (web app redeployed from Penny-web `4b75c59`, shops not redeployed). New wallet `CDJTJJ57WESLKRSKH557IODC3E62QNS3YVCU6URT2KIKNMZ7XVC3FAQK`, simulated passkey, two sellers approved at 0.50 each. The terminal paid our article and Stellar's demo (`8f0e801e92ded611c7c6d565c9a25097013b39fcbdffeb731be784cef2d3f4ef`, 17,350 stroops, sent by Stellar's own facilitator). It refused our file shop, and so did the chain once the list was deleted from the terminal's files. Nobody has done this by hand yet.
- Our live policy's own storage was renewed to 175 days, about 2027-06-21: `6803bc2babcc9e9be4f65125ce0486e2cb983455d0c09ceeb0baa4046c3f9992`.
- Until the shops are redeployed with R9.78, a terminal paired on the live site has 30 days of storage, not 90. So a standard shop may refuse it after about a day without a payment. `stellar-pay` then says to pair again.

## 2026-12-28 · R9.77 by hand, and a correction to the storage rent above (R9.78)
**By hand, on the live site.** The user paired a terminal for Stellar's demo shop with their own passkey (rule 5 of `CBLFYJDS7KE35LXMFVQAZBZTO42KNHRUYKTTFUXNSPZ7HQAIACV7BSR2`) and paid it 0.01 USDC: `182dd8ce489aadd593ab46f315f87c241e7935a8138d575317d50aaaf5246a59`, sent by the demo's own facilitator. They finished by pasting the wallet and typing the rule number into the terminal.

**That payment cost 345,338 stroops, not about 17,000.** The notes above say a terminal paired on the live site has 30 days of storage. That's wrong: a new entry gets the network's minimum, 7 days, and the first payment that reads it renews it to 30. Three entries that rule uses went from 7.0, 7.0 and 6.5 days to 30 in that transaction, and 332,581 of the stroops were rent.
- The earlier live payment to the demo (`8f0e801e92ded611c7c6d565c9a25097013b39fcbdffeb731be784cef2d3f4ef`) was cheap only because the same terminal had paid our article first.
- Stellar's demo took a payment declaring 399,918 stroops, so its ceiling is above the library's default of 50,000. It can't show whether a shop with the default would accept.

**Checked against the default.** Two throwaway wallets, each paired for Stellar's demo. Their first payment was signed but not sent, and given to the official facilitator (`@x402/stellar` 2.34) with its default settings:

| `/relay` used | Rule stored for | Declared fee | Answer |
|---|---|---|---|
| The live site's, without R9.78 | 7.0 days | 390,613 | refused, `invalid_exact_stellar_payload_fee_exceeds_maximum` |
| The merged one, with R9.78 | 90.0 days | 23,215 | valid |

So until the shops are redeployed, a shop with the default ceiling refuses a new terminal's first payment, and pairing again doesn't help. `pnpm test:integration` now fails if a new terminal's first payment declares more than 50,000 stroops.

**Full run with that check** (34 steps passed, merged `/relay`): the first payment declared 23,643 stroops (`69833c167782c145b4d17ce9ad30129218eddfa7de745b8a007f6048744a90e8`), and the same terminal then paid Stellar's demo (`387921adff071ba112f477f0d0254f8c03c4ef99e226bb4e7f2b40fc500142b8`). An earlier run stopped when the Mac's lid was closed, and the script had counted the stopped program as a success. It now counts that as a failure.

**Live since the shops redeploy (same day, hub `58b2826`, Penny-merchants `f548696`).** Two new throwaway wallets on the live site:
- A terminal paired through the live `/relay` had its rule, wallet and balance stored for 90.0 days. The official facilitator with default settings accepted its first payment: 23,747 stroops declared. It was signed but not sent.
- In a test Chromium with a simulated passkey, a terminal was paired in the live web app for Stellar's demo only, and paid it as its very first payment: `abe6920d2913fe7735d9f3fbf5b947e73a9e3bc632ad0e0419069f14700690f9`, 23,854 declared, 18,148 charged. Another seller was refused by the terminal, and by the chain once the list was deleted.
- Paying the rent ahead cost the fee account 0.37 XLM each time, more than the 0.27 to 0.31 measured locally. Approving took 18 s in the browser, as before.
- Terminals paired before the redeploy don't get this. They have 30 days of storage from their first payment on, so pairing again is what helps them.

## 2026-12-28 · R9.88: x402 shops run by other projects
A new wallet (`CCABMKTRQNU4Q7FKAEZB2M36MIGNKTDIBGJEGBDPUFDWHFXEXLTC2YQ5`, software passkey) on the live site, and the `stellar-pay` file from the release page. The shops came from the READMEs of 143 public GitHub projects about x402 on Stellar: five answered with a price in testnet USDC that made sense to pay. A sixth asks for payment to the USDC contract itself, which would lose the money.
- One terminal was paired for four of them (0.25 USDC each a day). It paid rail402's demo 0.001 `63fd6bbd9dc6741b678687a3f65696a9a9c3e5099ecda6b57799757659d64fc9`, Mooring's 0.001 `9622a227eb44fb478ddfba28e1132e8194e126ec815565b43fe1d537769f0444` and Nirium 0.05 `2fbd0931da4082989c6a6bee563560369c69cf66449dfd6fb6aa599f0576a335`. It refused Accensa's shop, which wasn't on its list.
- A second terminal, paired for Accensa's example seller only, paid it 0.25 `f1ee0eba3b87ea7fb9e0489277ae67e60e2618a53ffab69a34fbdc8f93d862d3`.
- Each payment was sent by a different account, none of them ours, and cost it 18,150 to 18,153 stroops. That includes both terminals' first payments, so paying the rent ahead (R9.78) works at shops we don't run. Each took 14 to 17 seconds.
- **encore402 refused.** It first wants an `Idempotency-Key` header, which `stellar-pay pay -H` can add. Then its own check says the payer "must be an ordinary G-account". The terminal reported the payment as not confirmed and exited with 4, and the seller's account shows no payment from us.

## 2026-12-28 · R9.82: a wallet's own entry lapses after 7 days, and the next payment restores it
The wallet from the day 1 spike (`CD6V3XROGIJSNCVNI2HHZK5MCEM26PV2YUZLP7GVI5TXYJUGUGG46DOP`, created 2026-12-21) paid the live site's article from the terminal, before and after its entry lapsed. Its key has OpenZeppelin's limit.
- It paid at 08:40 UTC (`c633ec5143d08ec8a87b9c0871a886747b19cb75d51c9d6d3818de59230f470e`), and its entry still had 4 hours left afterwards. So paying doesn't renew it.
- By 12:43 UTC the entry had lapsed. `limits --on-chain` still listed the wallet's four rules.
- The next payment went through like any other, in 17 seconds: `d64e31676e8388d63bd5838056470fbbac2e9b3dedc4b3578003f32931d85a27`. The transaction names one archived entry, the wallet's own. The network restored it in the same step, for another 7 days.
- That cost the shop's fee account 110,140 stroops. The same payment three minutes later cost 67,024 (`081edd86cd2603c89ef74b2f29f25e3717b4daf5abaf6f4de68ddf2cfe61f7bb`), so restoring a wallet costs about 43,000 stroops, or 0.004 XLM.
- Worked out, not tried: added to a seller terminal's usual 23,000, that passes the 50,000 ceiling of a standard shop. `/relay` already pays for the wallet's entry 90 days ahead when such a terminal is paired (R9.78).

**Not shown: a device that was paired and then never used for 7 days.** Its rule, key and limit lapse too. Here the payment at 08:40 had just renewed those. The network restores them the same way, but we haven't seen it. The first one old enough whose key still exists is the web app's rule on the user's own wallet, about 2027-01-02 (R10.15).

## 2026-12-28 · R9.90: a payment waits for Horizon with no time limit
Found in the same test, when one payment took 39 seconds. After a payment is approved, the x402 library asks Horizon how fast ledgers are closing (T26). Neither the library nor the Stellar SDK sets a time limit on that call. This network's DNS was giving Facebook's address for `horizon-testnet.stellar.org`.

Tried from the terminal on the live site, with stand-ins for Horizon on this Mac:

| Horizon | The payment |
|---|---|
| Answers | Paid in 10.0 and 12.6 s (`5256101c0da5c8a3459e2b9a87d0cba08d695d28bdb209d8021189eb26ca1b3d`, `1f702932cb7c366d188d2712ded426abf065e5bb3764da0bf77df8bb59218269`) |
| Can't be reached | Paid in 27 s, 17.8 of them on that call (`6d953acc4a86802694cba320a3420082729a884b28e95bf2a447f03ad608a977`). Node gave up, and the library went on with its default of 5 s a ledger |
| Answers 503 at once | Paid in 13 s (`e857249e3770711afac44cb5c67e4202c3b0a8e9d4ff1615604783a9d663bb35`) |
| Drops the connection after 60 s | Paid in 73 s (`7eb06ce21a54135e1ad9d46507edc4bad7532c374fb44673a4d38ccdf63f808b`) |
| Takes the connection and never answers | Still waiting after 9 minutes, when the stand-in was stopped. By then the signature's time was up: "Could not sign the payment", and nothing was paid |
| Never answers, with a 3 s limit on that call (a trial, not in the code) | Paid in 15 s (`8f817e8f70d3c79ea144037ef9685bd4163a17522e3ece717c71837db9db13ab`) |

So T26 was wrong that Horizon being down can't break a payment. The web app and the extension share this code, but weren't tried.

## 2026-12-28 · R9.90: the time limit, tried live
Horizon was a stand-in on this Mac that takes the connection and never answers. The web app and both downloads were the published ones, paying the live shops.

| Case | The payment |
|---|---|
| Web app before the fix | Paid in 40.7 s |
| Extension before the fix | Still waiting after 75 s, then "Failed". Nothing was paid |
| Terminal after | Paid in 13.3 s (`1816360f2aed0d89cf770927d878a408025e4107179086b14f5ebafc17baf7be`) |
| Web app after | Paid in 18.1 s |
| Extension after | The article opened in 14.6 s |
| Terminal after, Horizon answering | Paid in 20.2 and 20.7 s (`10bde70101e9129fe08bd94227d17651ec811e0df8026c365031f6e2feac74d7`, `7ba4785330e6d62919a288ffe9c4f4f5d3ca34e735c85f724933cb8f414a6538`) |
| Private shops with the fix, Horizon silent for them too | Paid in 16.3 s (`9e45347016b67f617fdb2217f9eb87b02a5b49350170eda6ae371089a2b26795`) |

- A browser on the same network gave up on a plain read of Horizon after 75.0 s. That's how long a payment there could wait before.
- **Correction:** T34 first said the live shops run in the same region as Horizon. Vercel runs them in Cape Town (`cpt1`), and Horizon is in the US. *(This correction was itself wrong, see 2026-12-29 below.)*

## 2026-12-28 · R9.91: two buyers at the same moment
In the same tests, a terminal paid the live shops one second after a browser did. It got no answer for 60 seconds, Vercel stopped the request, and nothing was paid. The shops' log showed only the timeout.

The cause, reproduced with two private shop servers that share one fee account, as on the live site: both took the account's next number, and each number can land once. `/relay` and the faucet have the same problem.

| Two servers, two requests at the same moment | Before | After (D49) |
|---|---|---|
| Payments | 4 of 6 paid. One failed after 15 s, one was cut off after 64 s, one took 43.6 s | 10 of 10 paid, in 9.3 to 38.5 s |
| Creating a wallet | 1 of 2 | 4 of 4 |
| Adding a device | 1 of 2 | 4 of 4 |
| Test funds for different wallets | 2 of 4 | 8 of 8 |
| One wallet asking both servers | Not tried | 8 wallets, 16 requests, 8 payments. Each wallet holds exactly 2 USDC |

- Before, paid: `a02c6e1abfeec37025dcebd713e926019e8668383c19679ce2023fafd9706af4`, `26d874eb7f7f4e3517cd53b7491a0d839e97b53e768bcaea45a059ce0dfd518c`, `1dc59148b17af83925e9b5826257127a65f35cb77958a7299b975290ea1a35f2` and `3812f85a85d41b3e027b740fac03bd2bb3431ed46968c1958d26e232ba13a8fd`.
- After, one pair per round: `36c8a5c8861e3dfc20b3c0c562bed7d583a20091fab5fc484338d80e4a935be0` and `b25838de2325ac0a8d9e5a81d1e6bb813871ba15ef6240efcfb2ee0d26a6ee58`; `3009047f3c71db38a108f578c81487d134b1ec9876213e838708402f3f79461a` and `2b94c7f64f117883625782a997a99e7fd266db9c7bf22ec4129fde63815da3f9`; `a4dc0857adbfdea4d25dcc5926057c06bcbbace326e98338549d62e8d0fcbfdc` and `f52785c8938d8f9d6fba49360af75c4e05e874f38dba051c1152ab39ab867c45`; `ef571ad3c183f7c4f62c5169bb8b808983058c35a89d0ab86fcc236f3589aa45` and `43829ecd31c271f579ba4f1d22b2cd499c713618e4ac9a9e7123a11fa85bb102`; `dcf4b4b3c3c94a149df2cb5fcf4b4e93e41f017e3b07eb401a1a47287fb41bfe` and `e341e7e0c96cbd1534eb10d243ab8c0cfb343604246dcafd41b566ac4e699f55`.
- One server alone was never the problem: four buyers at the same moment were all paid by the old code, in 19 to 40 s, one after another.
- One faucet request got "could not send right now" although nothing was wrong with the wallet. The log said only "unknown error", and it didn't happen again in 12 more requests or 150 plain reads. The log now names errors of that kind.
- Rounds where this Mac lost its network or slept in the middle of a step are left out.
- **Not tried:** four buyers on two servers with the new code, and any of it on the live shops, which still run the old code.
- **Added the same evening: four buyers** at the same moment on two servers with the new code, twice. All 8 payments went through. The first round took 19 to 39 s: `60e8408b2958d45730d883170cd4d0578bbe97b47ce92b86e7ccdc79ad649ea8`, `083cc3658465e8ef9f97293c0e1ba286a1f5c2183f8bf8ac1b150bb88d77e2ee`, `facbd93126f47dbf37c4fa16cee782c7cf39bcccbab21c03ecc95fee6a38fdee`, `38769833d6159ff123b00e668d6522390fcfdbf2623e15258b31830197fb9ac2`. The second took 32 to 68 s, close to the 60 s that the live site gives one request: `dc17b0a81e08d91dc089971e1182c39a100cc2a67ac565acfbc5624ecedea032`, `fff6c515f8d46c100099473d68a1a65bc665a206be56fba0919a2ad0c6fb56ca`, `d0a01ac2331f5cbc7c80d00234a577c4f31f1c33dabf5b427c341ec88cced27b`, `0359ffd211c5edd85cf19ab5eb7065f13b111a4f7139058a40b2e7afa0d00ff3`.
- **The production bundle**, two copies on this Mac: two buyers at the same moment, twice, 4 of 4 paid in 23 to 33 s (`2fbc1a730674553c453e403847d21290137e8c902390f0c2269662f7ea8d53eb`, `672e8a443f0837958763c6cf0e876cc58f47aeb0a1f15afe8d8cb183f4f66465`, `864a3ec73391bd2c9227605bbef80c69e790182729294c5db98de9f08e476386`, `7b087f48b1bc050f13a18565bef959b338b662edcb59a5d50c777820d44c3220`). Two new wallets that asked both copies for test funds hold exactly 2 USDC each. Both copies had built the same transaction, so both reported it.
- The full loop passed on the merged code: `pnpm test:integration`, 32 steps, first payment `8f63657a2a97ac460fea0ab3be4587c1ac874e1a1c9be11fd4e9037afd3b664f`.

## 2026-12-29 · R9.91: two people at the same moment, on the live shops
The shops were redeployed at 04:28 UTC with the new code (Penny-merchants `8b93b2c`). Two new wallets then did every step at the same moment on the live site, twice, with four wallets in all.

| Step | Went through | Time |
|---|---|---|
| Create a wallet | 4 of 4 | 4 to 11 s |
| Add a device | 4 of 4 | 9.5 to 16 s |
| Get test funds | 4 of 4 | 4 to 14 s |
| Pay for the article | 12 of 12 | 9.4 to 19.3 s |

- The live log shows one real clash, on the first round's test funds: two copies of the server used the same account number, and one tried again. Both wallets were paid (`478cc6d70acd8a4d61d4200d6c30db68077b626bfb7b4057e7d6ed722abbdc9c`, `6139201e02fe391d7600c13196148493983fb3a1a39304c05c3ac227d38cc6bc`). The log shows no clash between payments in these runs, so that part is shown only with private servers.
- The payments, in pairs: `305e402326265fde5b4d5fc71685486882db7ea6219ab30284c7ffe223d07b01` and `4ba8955e312eb8e39fb23697d60191f5d0d2873b22c2045c192e192c1636f281`; `1e83c5896e3458dc5717e7b755cea7cbce8d5d3d913fa17167717bd8958f5a7e` and `5a2433ad030eb16c0440ecde3c0c8ed7d7b6e465a1d7bd2fdc02d1d83f9770d9`; `b6521e25360f8ab1fed1007fa1d4a3128b09584411005ccce6e9343baf24727d` and `499d5339f061e5ab26dcdab85ca62b280f0f2df3287698717347761db8dec72f`; `fd0df2a2897fc34d63b16628f27d063f7b59f8df420bf34a2403c7fa47bfbe35` and `59da245d7d72cd9b4f4fa079fa3d59fef3c803950c493c243769dad23dddb87f`; `b4809cdf1de3e91c36b9e59f893083328a81c743f619d76cbbcc90b397b85bb8` and `4163c3617b5116e4bfde77ef9469218e861a2f769029f2ac8271f25f15e042b1`; `a6a7355687349af2cd531f80cc83212ad0cb7d6911539814a704c843b33538bc` and `325e1d012edbaedde868cf76d9b380954f52134720a2355a8a84ee9e2d275cb4`.
- The faucet ran low during the second round and bought itself 100 test USDC, so it refills with the new code too.
- **Where the live shops run:** Washington, D.C. (Vercel's `iad1`, AWS `us-east-1`), as `vercel inspect` shows. Horizon's testnet addresses are in the same AWS region, by Amazon's own list. T34 was right at first, and the correction of 2026-12-28 was wrong.

## 2026-12-29 · Correction to R9.88: Accensa's shop is our own
The notes of 2026-12-28 count Accensa's example seller among the shops run by other projects, and say that none of the accounts that sent the payments is ours. Accensa is another project of Penny's developer, so both statements are wrong or unproven for that shop.
- Without it, we tried four shops of other projects, and three were paid: rail402, Mooring and Nirium. encore402 takes only ordinary accounts.
- The payment to Accensa's shop is real (`f1ee0eba3b87ea7fb9e0489277ae67e60e2618a53ffab69a34fbdc8f93d862d3`). It shows that a shop with its own code takes Penny's payments unchanged, but not that an outside seller does.

## 2026-12-30: Penny stops at a new price (R9.92, D50)
**On testnet, against `pnpm demo`** (`pnpm test:integration`, all steps passed): a shop's answer was replaced after it had taken the payment, by a 402 asking 0.09. Penny stopped with `PRICE_CHANGED` after one send, and one payment of 0.05 left the wallet: `afa785ceb0c11f3a3b533135c7912be5c64e2fdfb9a4646cb1b5e04df1c4bfa5`.

**On the live site** (web app redeployed and both downloads replaced, from hub `3c57bff`), by script, in a test Chromium with new wallets and simulated passkeys:
- The web app paid an article: `d6fc7986ca2f814c493474beb4d740709dcc5d43c394149360e20f4f28fda806`, 14.9 s.
- With the shop's answer replaced by a 402 asking 0.09, it sent one signed payment, showed why it stopped and didn't ask again. Here the signed payment was held back, so nothing was paid.
- The new `stellar-pay.tgz` paired and paid: `682932d7cdab463b6fe85a3cbebe485d6fe9f9b9e4ad24f47e585b4f1a9de28c`.
- The new extension ZIP paired and paid: `76d0af3da39e24ddceb26bd849831db2efbda21c5521bbf07ebf6dbcba5b5f65`. Its new message for a changed price wasn't triggered in a browser.
