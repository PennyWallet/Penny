# DoraHacks submission: Penny (draft)

> Text for the Stellar Hacks: Full Orbit submission form, ready to paste. **The user submits** (ROADMAP R9.07).
> Before submitting: replace every `TODO`, re-read the status table against `ROADMAP.md`, and check every link works when logged out.

## Name
Penny

## One-liner
A passkey wallet that pays HTTP 402 requests in USDC on Stellar, with a daily limit per device enforced by the smart account itself.

## Links
- Code: https://github.com/PennyWallet/Penny (clone with `--recurse-submodules`)
- Live demo (testnet): https://penny-wallet-app.vercel.app
- How to run: the "How to run" section of the README
- Demo video: TODO (optional, R8.06)

## Description
More of the web now answers with **HTTP 402 Payment Required** and a price: a paid article, an API call, a download. The x402 protocol lets a site ask for a few cents in USDC on Stellar. What's missing is a wallet that ordinary people can use to pay those requests without seed phrases, and without trusting every browser tab with their whole balance.

**Penny** is that wallet. You create it in a web app with a passkey (Face ID, Touch ID, Windows Hello), and it lives on Stellar as a smart account. Each place you pay from, today the web app and a Chrome extension, gets its own key with its own daily limit. The **limit is enforced on-chain** by an OpenZeppelin spending-limit policy on the smart account, so a stolen or buggy device key can't spend more than that device's limit. Revoking a device from the web app removes its rule, and the chain refuses its next payment.

When a page answers 402, Penny:
1. reads the price;
2. checks the asset by its contract ID;
3. decides whether to pay on its own (small amounts on sites you trust), ask you, or refuse;
4. signs one Soroban authorization for `USDC.transfer(wallet → merchant)`, once;
5. retries the request with the payment.

In the extension the tab reloads with the payment attached, so the page you're looking at is the one that opens. Fees are sponsored, so you only ever see the price.

## How it uses Stellar
- **Smart accounts** (OpenZeppelin stellar-accounts v0.8.0 via `smart-account-kit` 0.11): one contract per user, with the passkey under the default rule and one rule per device.
- **WebAuthn verifier** for the passkey and the **Ed25519 verifier** for device keys.
- **Spending-limit policy**, one per device rule: a rolling daily limit, counted on-chain even when a third party submits the transaction.
- **x402 on Stellar**, the official `@x402/stellar` exact scheme, settled by our own facilitator, which accepts smart-account payers (C-addresses).
- **USDC Stellar Asset Contract**, matched by contract ID, never by asset code.
- **Fee sponsorship:** wallet deploys and admin changes go through our relayer endpoint, and settlement fees are paid by the facilitator.

## What works (testnet, with evidence)
| | Evidence |
|---|---|
| Passkey wallet created, fees sponsored | `eb2046f1664e79ea5ea337dead7cfbb26f36bde99e07080b20ae502951e6907a` |
| Device key pays an article through x402 | `c9f3df5dc9bae89dda0e27bfb96d533e1c006a64b40869f3c1e9467fe80fe868` |
| Over-limit payment fails **on-chain** | `7d248cd740ca1535f12913f2ef09705e18af687bd24def03e084175dd68d0ec4` |
| Device revoked, its next payment refused | `031686d146815578de418d018aefed072ec0cac2f2a604ffa3931ad36621b447` |
| Chrome extension paired by passkey and paid an article in the tab | `8c4fc7fd01b551b80f3deb518c53914748654594db5b007f9868eb0e8bebc540` |
| Full scripted run on fresh keys: create, add device, fund, pay, over-limit refused, revoke, refused, pair | article `e1531d23c6cd9bb4f3097b9020438ec3f57ee1747daaa8492314ffd85cf49ffd` |

TODO before submitting: add the extension's auto-pay, above-limit and revoke hashes (R6.08, R7.01) if they're recorded by then.

## Shared testnet contracts used
| | Contract |
|---|---|
| USDC (Stellar Asset Contract) | `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` |
| Smart account WASM (stellar-accounts v0.8.0) | hash `c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1` |
| Passkey (WebAuthn) verifier | `CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F` |
| Ed25519 verifier (device keys) | `CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4` |
| Spending-limit policy | `CC3CEYQAP6NPNFIYSWL5MVZRCPJZGWX4XO7WDEJOUVGO2FZX5OONYPA5` |

## Honest limits
- **Testnet only**, built on unaudited contracts and kits.
- **Limits:** only the daily limit per device is on-chain. Auto-pay limits, trusted sites and the per-site budget are checks in Penny's client.
- **Not built yet:** MPP (moved to after the hackathon, because the MPP library didn't support our SDK version or smart-account payers), the CLI, and an on-chain per-site budget.
- **Speed:** a payment takes about 10–15 s on testnet, mostly waiting for the ledger before the content is released.
- **A second browser needs a link once:** the shared testnet indexer has no deploy records for new wallets, so instead of relying on it, Penny's Settings makes a link/QR code with the wallet's public facts; the new browser verifies them on-chain and asks for the passkey.
- **Other x402 sites:** a Penny payment emits the on-chain spending limit's event as well as the transfer. The standard x402 facilitator rejects that (Stellar's own demo answers `invalid_exact_stellar_payload_event_not_transfer`), so Penny pays sites whose facilitator allows the policy event, like ours (D23).
- **Live demo:** https://penny-wallet-app.vercel.app (the wallet, installable as an app on a phone) and https://penny-shops.vercel.app (demo shops, facilitator, faucet and fee relayer), testnet only. The live wallet reads the chain through the shops server's `/rpc` pass-through, because free public testnet RPCs throttle browsers. Everything also runs locally with `pnpm demo`. Testnet USDC has no value.

## Team
TODO: names and roles, as the user wants them shown.
