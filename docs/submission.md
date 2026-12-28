# DoraHacks submission: Penny

> Text for the Stellar Hacks: Full Orbit submission form, ready to paste. **The user submits** (ROADMAP R9.07).
> Last checked 2026-12-28: links opened logged out, transactions and contracts looked up on testnet. Copy from "Name" down.

## Name
Penny

## One-liner
Give your AI agent a budget it can't exceed: a Stellar wallet that pays HTTP 402 requests in USDC, with a daily limit per agent enforced by the chain.

## Links
- Code: https://github.com/PennyWallet/Penny (clone with `--recurse-submodules`; a plain clone fetches the rest on the first `pnpm install`)
- Live demo (testnet): https://penny-wallet-app.vercel.app, with demo shops at https://penny-shops.vercel.app
- Chrome extension, ready to load (testnet): https://github.com/PennyWallet/Penny/releases/tag/extension-testnet
- `stellar-pay` for scripts and agents, one command to install (testnet): https://github.com/PennyWallet/Penny/releases/tag/stellar-pay-testnet
- How to run: https://github.com/PennyWallet/Penny#how-to-run
- Demo video (2:18): https://github.com/PennyWallet/Penny/releases/tag/demo-video

## Description
Software is starting to buy things: an agent calls a paid API, the API answers **HTTP 402 Payment Required** with a price, and the x402 protocol lets the agent pay a few cents in USDC on Stellar. But giving software a wallet or a card means trusting it with everything in there. A bug, a loop or a clever prompt can empty it.

**Penny** gives each agent its own key and its own daily budget. You create the wallet in a web app with a passkey (Face ID, Touch ID, Windows Hello), pair a terminal once, and the script runs `stellar-pay pay <url> --yes` from then on. You can also choose which sellers it may pay (`stellar-pay login --seller <paid page>`): the chain refuses everyone else, and that terminal can pay x402 shops outside Penny, such as Stellar's own demo. The same wallet pays from the web app and a Chrome extension, each with its own key. The **limit is enforced on-chain** by an OpenZeppelin spending-limit policy on the smart account, so a stolen or buggy device key can't spend more than that device's limit. Revoking a device from the web app removes its rule, and the chain refuses its next payment.

When a page answers 402, Penny:
1. reads the price;
2. checks the asset by its contract ID;
3. decides whether to pay on its own (small amounts on sites you trust), ask you, or refuse;
4. signs one Soroban authorization for `USDC.transfer(wallet → merchant)`, once;
5. retries the request with the payment.

In the extension the tab reloads with the payment attached, so the page you're looking at is the one that opens. Fees are sponsored, so you only ever see the price.

**For sellers:** any x402 shop on Stellar testnet can take Penny payments by pointing at our facilitator, one changed line. Being paid from the web app takes a few more. There's a [guide](https://github.com/PennyWallet/Penny/blob/main/docs/accept-penny.md) and a small example shop.

**Compared with what exists:** Stellar Agent Wallet already offers agents on-chain caps and x402, and stellar-agent-pay is a CLI plugin with locally checked limits. Penny does one job: you set it up in a web page with a passkey, and one wallet then pays from the terminal, the web app and the browser, each with its own on-chain limit. Stipend, also built for this hackathon, puts approved sellers and monthly budgets on-chain for a team's agents, and runs on your own machine. A terminal with approved sellers pays through the standard x402 facilitator. For devices that use OpenZeppelin's on-chain spending limit, whose extra event the standard one refuses, Penny runs its own. The [README](https://github.com/PennyWallet/Penny#similar-projects) has the comparison.

**In the Stellar CLI:** with `stellar-pay` on your PATH, `stellar pay pay <url> --yes` works as a plugin (paid on testnet: `4d2c722f28908a621f3fd2836e578c1c258fb9cced25e26e724a42c268915e4a`).

## How it uses Stellar
- **Smart accounts** (OpenZeppelin stellar-accounts v0.8.0 via `smart-account-kit` 0.11): one contract per user, with the passkey under the default rule and one rule per device.
- **WebAuthn verifier** for the passkey and the **Ed25519 verifier** for device keys.
- **Spending-limit policy**, one per device rule: a rolling daily limit, counted on-chain even when a third party submits the transaction.
- **Our own Soroban policy** in Rust ([`contracts/site-budget`](https://github.com/PennyWallet/Penny/tree/main/contracts/site-budget)): `stellar-pay login --seller` pairs a terminal that can pay only the sellers you approved with your passkey, each up to its share of 1 USDC a day. The chain refuses anyone else, even if the terminal's own files are changed. It emits no event, so standard x402 facilitators settle its payments. It works on the live site. The contract is unaudited.
- **x402 on Stellar**, the official `@x402/stellar` exact scheme, settled by our own facilitator, which accepts smart-account payers (C-addresses).
- **USDC Stellar Asset Contract**, matched by contract ID, never by asset code.
- **Fee sponsorship:** wallet deploys and admin changes go through our relayer endpoint, and settlement fees are paid by the facilitator.

## What works (testnet, with evidence)
| | Evidence |
|---|---|
| Passkey wallet created, fees sponsored | `eb2046f1664e79ea5ea337dead7cfbb26f36bde99e07080b20ae502951e6907a` |
| On the live site, by hand: new wallet, test funds, article paid, in 85 seconds | `37d776b4ec87049f4b96fbf8c7ffaca9de9b98362990569f35c40e90622f69b3` |
| Device key pays 0.01 USDC through x402 and our facilitator | `c9f3df5dc9bae89dda0e27bfb96d533e1c006a64b40869f3c1e9467fe80fe868` |
| Over-limit payment fails **on-chain** | `7d248cd740ca1535f12913f2ef09705e18af687bd24def03e084175dd68d0ec4` |
| Our own Rust policy refuses a seller that isn't approved, **on-chain** | `eda9e2d8675501532aa9d987d40446ea40a42ab47faf33a4eefd7a8b1f678f7a` |
| On the live site, by hand: a terminal paired for Stellar's own x402 demo shop, which we don't run, pays it through that shop's facilitator | `182dd8ce489aadd593ab46f315f87c241e7935a8138d575317d50aaaf5246a59` |
| A terminal pays four x402 shops run by other projects, each through the facilitator it already uses, with nothing changed on their side (scripted; a fifth we tried takes only ordinary accounts) | `63fd6bbd9dc6741b678687a3f65696a9a9c3e5099ecda6b57799757659d64fc9`, `9622a227eb44fb478ddfba28e1132e8194e126ec815565b43fe1d537769f0444`, `2fbd0931da4082989c6a6bee563560369c69cf66449dfd6fb6aa599f0576a335`, `f1ee0eba3b87ea7fb9e0489277ae67e60e2618a53ffab69a34fbdc8f93d862d3` |
| `pnpm demo:agent`: a page tricks an agent into paying the wrong seller. The terminal without approved sellers paid (this transaction); the one with them was refused by the chain | `02c4ec5f26606d7a2b7d1d6fca47d727334d1da60687954ff081426729a5fd0d` |
| A script pays with `stellar-pay --yes`, no prompt | `ee03cbe545b2e8a918530158484af3fd32077c608008aefe89626b9eb8d233ff` |
| `stellar-pay` pays an MPP charge on the live demo | `9ee119d2511adff568203d9541c520f216282e095d1ab0923e528d20efaea4df` |
| Our example shop, run as a separate project, is paid through our facilitator | `397ee8872d73be7ab8e6b498a71879d65bdaa1682582ccb5479cbc1cba96a66a` |
| A backup passkey removes the main passkey (software passkeys) | `081bfb735d3390140ecf36f3c281121c830de8868880ad6f9c37bede44ebf238` |
| Device revoked (this transaction), then its next payment refused | `031686d146815578de418d018aefed072ec0cac2f2a604ffa3931ad36621b447` |
| Chrome extension paired by passkey and paid an article in the tab | `8c4fc7fd01b551b80f3deb518c53914748654594db5b007f9868eb0e8bebc540` |
| Chrome extension pays a trusted site without asking | `36d233c5710aa06f2262f9a96ef1a7d9d02bb67be559d59d46634e88a77ecb76` |
| Chrome extension pays 0.25, above the auto-pay limit, after asking | `10c38dde3ba5e55fe9243ffd4bea86b3a6ebd6f725ffbc5540c33e811a775b60` |
| A site that keeps charging is stopped at the 1 USDC site limit; last payment before the refusal | `7e566082fa2d302aee63c748a820e8ec66d1d3d2984669e1146b24e9b9713bac` |
| Full scripted run on fresh keys: create, add device, fund, pay, over-limit refused, revoke, refused, pair | article `e1531d23c6cd9bb4f3097b9020438ec3f57ee1747daaa8492314ffd85cf49ffd` |

## Testnet contracts used
All but the last are shared ones we didn't deploy.

| | Contract |
|---|---|
| USDC (Stellar Asset Contract) | `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` |
| Smart account WASM (stellar-accounts v0.8.0) | hash `c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1` |
| Passkey (WebAuthn) verifier | `CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F` |
| Ed25519 verifier (device keys) | `CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4` |
| Spending-limit policy | `CC3CEYQAP6NPNFIYSWL5MVZRCPJZGWX4XO7WDEJOUVGO2FZX5OONYPA5` |
| **Ours:** seller policy, live site | `CALSMEJ52JJN3RNXN6OI2KUPGOCLSYSYS63Q7MG2R46NYCPBSI7XGPKD` |

## Honest limits
- **Testnet only**, and nobody has audited Penny. OpenZeppelin [audited a v0.7.0 release candidate](https://www.openzeppelin.com/news/stellar-contracts-rc-v0.7.0-audit) of the account contracts; we use v0.8.0 and found no audit of it.
- **Limits:** on-chain are the daily limit per device, or for a terminal with approved sellers, the list and each seller's share. That second kind relies on our own unaudited contract alone. Auto-pay limits, trusted sites, the 1 USDC per site a day and the terminal's list of approved shops are checks in Penny's client.
- **MPP works only at shops set up like ours.** Stellar's official MPP package refuses smart-account wallets, so our shop uses the general MPP library and our own facilitator. It's on the live demo. The answers our MPP shop sells are written in advance; no AI model runs.
- **Not built yet:** changing a device's limit or its sellers after adding it (pair again instead).
- **Recovery:** a real backup passkey opened the wallet in a second browser; removing the lost passkey with it was proven on testnet with software passkeys. It needs a recovery link the user has saved.
- **Costs:** a payment cost us 0.005 to 0.035 XLM in fees on different days, so with real money we'd set prices at 10 cents or more for now. Numbers and open questions: https://github.com/PennyWallet/Penny/blob/main/docs/costs-and-pricing.md
- **Speed:** a payment takes about 9–15 s on testnet (our target was 5 s), mostly waiting for the ledger before the content is released.
- **A second browser needs a link once:** the shared testnet indexer has no deploy records for new wallets, so instead of relying on it, Penny's Settings makes a link/QR code with the wallet's public facts; the new browser verifies them on-chain and asks for the passkey.
- **Other x402 sites:** a terminal paired for a shop pays it through that shop's own facilitator; we've paid Stellar's own demo shop and four shops of other projects this way. Shops that keep the x402 library's default fee limit can be paid too. The web app, the extension and other terminals emit the spending limit's event as well as the transfer, which the standard facilitator rejects (`invalid_exact_stellar_payload_event_not_transfer`), so they pay only sites whose facilitator allows it, like ours.
- **Live demo:** https://penny-wallet-app.vercel.app (the wallet, installable as an app on a phone) and https://penny-shops.vercel.app (demo shops, facilitator, faucet and fee relayer), testnet only. The live wallet reads the chain through the shops server's `/rpc` pass-through, because free public testnet RPCs throttle browsers. Everything also runs locally with `pnpm demo`. Testnet USDC has no value.

## Team
Teescom, solo developer (design, code and testing). https://github.com/Teescom
