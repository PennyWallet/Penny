# Security pass (R7.05)

First run on 2026-12-21. The code checks below (mainnet strings, `navigator.credentials`, HTML injection, `eval`, `console` in core, one SDK) were rerun on 2026-12-25 and 2026-12-26 with the same result. Rerun them if code changes before the freeze (R9.04).

## Constraints.md checks

| Check | Result |
|---|---|
| No mainnet strings in our code (`Public Global Stellar`, `CCW67TSZ`, `horizon.stellar.org` in `apps packages scripts`) | ✅ none |
| `navigator.credentials` only in `apps/web` | ✅ none in core, extension, CLI |
| No `dangerouslySetInnerHTML` / `innerHTML =` | ✅ none; paid HTML only in `<iframe sandbox="">` |
| No `eval` / `new Function` | ✅ none |
| No `console.*` in `packages/core` | ✅ none |
| No floats on money in `money/ decide/ protocols/ pipeline/` | ✅ none (lint also bans them) |
| No `eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `any` (outside the throwaway spike) | ✅ none |
| No `.only` / `.skip` tests | ✅ none |
| One `@stellar/stellar-sdk` | ✅ 17.4.0 only |
| Dependencies vs §2.1 allowlist | ⚠️ see findings 1–2 |

## Secrets

- Full git history of all five repos (hub, Penny-core, Penny-web, Penny-merchants, Penny-extension) scanned for Stellar secret seeds (`S` + 55 base32) and key-like assignments: **0** found. That was a regex scan. CI runs `gitleaks` over the full history of all five repos on every change.
- `.env` is git-ignored; only `.env.example` is tracked.
- Production PWA build with canary values in every server secret (`RELAYER_API_KEY`, `FACILITATOR_SECRET`, `FAUCET_SECRET`, `RELAY_SPONSOR_SECRET`, `MERCHANT_*_SECRET`): **no canary in the bundle**. That was before MPP support, so the bundle now also carries `mppx` (D38).
- The bundle contains mainnet URL strings (`horizon.stellar.org`, `mainnet.mercurydata.app`) as **library defaults** inside the Stellar SDK and smart-account-kit. Penny passes its own testnet Horizon and indexer instead (T26, T27), so the defaults are never called. The README says so.

## ARCHITECTURE.md §11, threat by threat

| Threat | Evidence |
|---|---|
| Big payment | `decide.test.ts` (ask over auto-pay, deny over cap); **on-chain**: `pnpm test:integration` step 5, an over-cap payment from a fooled client refused by the policy (R7.02) |
| Draining with small payments | Site budget and 10 s limit checked again right before signing, across tabs (D39): `fetch.test.ts` with 30 requests at once, and four tabs in a real browser. A greedy site was stopped at 1 USDC in the user's Chrome (R6.08) |
| Compromised device key | Loss bounded by the on-chain cap (R7.02); revoke: rule removed and the key's next payment refused by the chain (R5.08, R7.02 step 6) |
| Malicious pairing link | `pairing.test.ts` (13 tests: code, on-chain verification). `/approve` shows the same code on both sides, the device checks the rule on-chain, and it was used by hand from the extension and terminal (R5.07) |
| Double charge on retry | `fetch.test.ts` (sign once, resend same payload). If a shop refuses and asks a new price, every surface stops without signing again (D50, R9.92). **What's left:** a person who starts over within 2 minutes can still pay twice (in the README). A React double-run in `/pay` was found and fixed in R5.06 (only one of two calls was ever approved, so no double charge happened) |
| Replay | `expiry.test.ts` (≤ 120 s from ledger close times); Soroban nonces |
| Spoofed merchant text | Approval sheet shows the domain, full origin and payee; the site's text is quoted and labelled "The site says:", plain text only (R5.06, browser) |
| Look-alike domains | `validate.test.ts` (punycode display domain) |
| Asset spoofing | `validate.test.ts` (SAC contract ID only) |
| Popup spam | Mute after 3 rejections seen in the browser (R5.06). The extension opens one window per origin (R6.05) |
| History leaks | Path only, no query string, in receipts; "Clear history" (R5.09). The extension is off in incognito (R6.01) |
| Secrets in the repo | See "Secrets" above |
| Unaudited kits | Testnet banner on every PWA screen and on the merchant pages; first lines of the README |
| Draining the faucet | Deployed Penny wallets only, 30 claims an hour in all: `faucet.test.ts` (D40) |
| Leaked logins | Caller headers stay behind on a redirect to another site: `fetch.test.ts`, `redirects.test.ts` (D39) |

## Findings of the first run

All closed: 1–2 in R7.06, 3 in R7.01, 4 in the README, 5 needs nothing.

1. **`Constraints.md` §2.1 is stale on MPP.** It says `@stellar/mpp`/`mppx` are "not installed yet", but they were installed under exception X2 (user decision at R1.11), in `packages/core` and `apps/merchants`; no P0 code imports them. Fix the wording → **R7.06** (protected file: needs the user's OK).
2. **`apps/merchants` depends on `@penny/core` (workspace)**, which the merchants row of the allowlist doesn't list (the `scripts/` row does). It only uses config and constants. Add it to the merchants row → **R7.06**.
3. **A revoked device's payment shows "Something went wrong: Could not sign the payment".** The chain's `Error(Auth, InvalidAction)` should be recognised and the device shown as disconnected → part of **R7.01** (revoke end to end).
4. **Mainnet URL strings from library defaults are in the bundle** (unused). Say so in the README's honesty section → **R9.01**.
5. `gitleaks` isn't installed locally; CI covers it. No action.
