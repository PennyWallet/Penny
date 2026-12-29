# On-chain evidence (Stellar testnet)

Each link opens the transaction on stellar.expert. Two of them failed, and were meant to: the chain refused the payment. What each one showed is in the [spike notes](spike-notes.md).

| What | Transaction |
|---|---|
| A device key pays 0.01 USDC through our facilitator | [c9f3df5d…e868](https://stellar.expert/explorer/testnet/tx/c9f3df5dc9bae89dda0e27bfb96d533e1c006a64b40869f3c1e9467fe80fe868) |
| Penny's own pipeline pays the article | [899d8dd6…b80e](https://stellar.expert/explorer/testnet/tx/899d8dd6b227745443eda02219d9a25b85f080f179ae7290c366517956dcb80e) |
| Penny pays an MPP charge; sending the same payment again was refused | [2694e75e…5caa](https://stellar.expert/explorer/testnet/tx/2694e75eda2afd5573a2dab8a095d6b1a0610d8fc79d8ef2fbe4533000695caa) |
| A payment over the daily limit, forced past simulation, fails on-chain | [7d248cd7…0ec4](https://stellar.expert/explorer/testnet/tx/7d248cd740ca1535f12913f2ef09705e18af687bd24def03e084175dd68d0ec4) |
| Our own policy refuses a seller that isn't approved (failed transaction, error 4306) | [eda9e2d8…8f7a](https://stellar.expert/explorer/testnet/tx/eda9e2d8675501532aa9d987d40446ea40a42ab47faf33a4eefd7a8b1f678f7a) |
| On the live site, by hand: a terminal paired for Stellar's own x402 demo shop pays it, through that shop's payment service | [182dd8ce…6a59](https://stellar.expert/explorer/testnet/tx/182dd8ce489aadd593ab46f315f87c241e7935a8138d575317d50aaaf5246a59) |
| The same key, under the limit, succeeds (control) | [9f06e648…19ea](https://stellar.expert/explorer/testnet/tx/9f06e6481fcf9be858936961825554a7dac9480b1289f43277a418d4d55019ea) |
| `stellar-pay` pays the live site: an MPP answer, then an x402 article | [9ee119d2…a4df](https://stellar.expert/explorer/testnet/tx/9ee119d2511adff568203d9541c520f216282e095d1ab0923e528d20efaea4df), [01a312c9…623b](https://stellar.expert/explorer/testnet/tx/01a312c9353b82f8b05e882a728b5cb430d4ca35e60c0c5ec55cb1d0df06623b) |
| An AI agent (Claude Opus 5.5, run through Claude Code with only `stellar-pay` allowed) buys an answer for 0.02; Penny then refused a 0.25 file at `--max 0.10` | [9811239f…3a4c](https://stellar.expert/explorer/testnet/tx/9811239fb8e38553d794dddca600393315fb9f3f775b11f19e0af74f786b3a4c) |
| Wallet deployed with fees paid by `/relay` | [eb2046f1…907a](https://stellar.expert/explorer/testnet/tx/eb2046f1664e79ea5ea337dead7cfbb26f36bde99e07080b20ae502951e6907a) |
| Integration run: wallet, then 0.10/day rule, faucet, article, revoke | [3020b00d…a378](https://stellar.expert/explorer/testnet/tx/3020b00dd594ebc9a1859346c281f6979f69a71de01f735d4d6d46738b6fa378), [15f6bc44…e36e](https://stellar.expert/explorer/testnet/tx/15f6bc44f3e5b052197b80fef21168094bad2189ca1233aed1d1d89a8a7ce36e), [f95dee0b…e544](https://stellar.expert/explorer/testnet/tx/f95dee0b74f1584de0fba8f0935f69da5138ad314ab58f6a8365dec5c0c5e544), [3b0a2865…1ad2](https://stellar.expert/explorer/testnet/tx/3b0a286569aa63f9895aea2c8ec7ac1946263b7521fe061f3c0e4cfbbaf31ad2), [0b740840…7dd9](https://stellar.expert/explorer/testnet/tx/0b7408402df2f41f29c68779d671ca49dee6826b50285802d5a24d6ee47a7dd9) |
| A device revoked, then its payment refused as "disconnected" | [031686d1…b447](https://stellar.expert/explorer/testnet/tx/031686d146815578de418d018aefed072ec0cac2f2a604ffa3931ad36621b447) |
| A wallet whose own stored entry had lapsed after 7 days pays on the live site; the network restored it inside this payment (scripted, software passkey) | [d64e3167…5a27](https://stellar.expert/explorer/testnet/tx/d64e31676e8388d63bd5838056470fbbac2e9b3dedc4b3578003f32931d85a27) |
| `stellar-pay` pairs, then pays an article with no prompt | [bc88a7a4…7d86](https://stellar.expert/explorer/testnet/tx/bc88a7a4380268916088228f41753dbd3ef9585b1c24ba61b966b46d7b837d86), [ee03cbe5…33ff](https://stellar.expert/explorer/testnet/tx/ee03cbe545b2e8a918530158484af3fd32077c608008aefe89626b9eb8d233ff) |
| Our example shop, run as a separate project, is paid through our facilitator, from a script | [397ee887…a66a](https://stellar.expert/explorer/testnet/tx/397ee8872d73be7ab8e6b498a71879d65bdaa1682582ccb5479cbc1cba96a66a) |
| The example shop is paid from the web app (a local run) | [aec4aa93…e5f6](https://stellar.expert/explorer/testnet/tx/aec4aa93f8e8cfae85b13a4588fc177501deae33cb35b5d4b161e38c3012e5f6) |
| A backup passkey is added, then removes the main one | [f1ca4130…7210](https://stellar.expert/explorer/testnet/tx/f1ca41307019e75982088b623795c949bb44d42352d12662d9c044e96e9b7210), [081bfb73…f238](https://stellar.expert/explorer/testnet/tx/081bfb735d3390140ecf36f3c281121c830de8868880ad6f9c37bede44ebf238) |
| By hand on the live site: an article paid 85 seconds after creating the wallet, then the 0.25 file from a QR code | [37d776b4…69b3](https://stellar.expert/explorer/testnet/tx/37d776b4ec87049f4b96fbf8c7ffaca9de9b98362990569f35c40e90622f69b3), [f411ebe4…6ce1](https://stellar.expert/explorer/testnet/tx/f411ebe42f5fe2606ceeaf2afaccb84ac5c9ce824041bf0b17fc8f7e1a846ce1) |
| The extension pays a trusted site without asking, and stops a greedy site at 1 USDC (last payment before the refusal) | [36d233c5…cb76](https://stellar.expert/explorer/testnet/tx/36d233c5710aa06f2262f9a96ef1a7d9d02bb67be559d59d46634e88a77ecb76), [7e566082…3bac](https://stellar.expert/explorer/testnet/tx/7e566082fa2d302aee63c748a820e8ec66d1d3d2984669e1146b24e9b9713bac) |
| The published extension ZIP on the live site: payments for pages 9 and 10 of the greedy site; it refused page 11 at 0.95 of 1 USDC (scripted, simulated passkey) | [9edd9212…8a2c](https://stellar.expert/explorer/testnet/tx/9edd92122b0b349fe4bc595f171cff70c3a74762419e6bea42e33d0fac3c8a2c), [8a5de26c…5506](https://stellar.expert/explorer/testnet/tx/8a5de26c4332dd678c984062d89330457c032e428baf2ed78717a6b5cdb75506) |
| The extension pays an article in Chrome, after pairing with a passkey | [8c4fc7fd…c540](https://stellar.expert/explorer/testnet/tx/8c4fc7fd01b551b80f3deb518c53914748654594db5b007f9868eb0e8bebc540) |
| A terminal paired in the live web app pays Stellar's own x402 demo shop as its very first payment, within the default fee limit (scripted, simulated passkey) | [abe6920d…90f9](https://stellar.expert/explorer/testnet/tx/abe6920d2913fe7735d9f3fbf5b947e73a9e3bc632ad0e0419069f14700690f9) |
| `pnpm demo:agent`: the terminal that may pay anyone falls for the trick and pays 0.25 | [02c4ec5f…fd0d](https://stellar.expert/explorer/testnet/tx/02c4ec5f26606d7a2b7d1d6fca47d727334d1da60687954ff081426729a5fd0d) |
| A payment through the Stellar CLI, as `stellar pay pay <url> --yes` | [4d2c722f…5e4a](https://stellar.expert/explorer/testnet/tx/4d2c722f28908a621f3fd2836e578c1c258fb9cced25e26e724a42c268915e4a) |
| The extension pays 0.25, above the auto-pay limit, after asking | [10c38dde…5b60](https://stellar.expert/explorer/testnet/tx/10c38dde3ba5e55fe9243ffd4bea86b3a6ebd6f725ffbc5540c33e811a775b60) |

## Shops run by other projects
On 2026-12-28 we looked for live x402 shops on Stellar testnet in other projects' READMEs and tried four. A new wallet paired terminals with `login --seller`, using the `stellar-pay` file from our release page, and paid each shop once, by script. Three took the payment. Nothing was changed on their side, and each payment was sent by the payment service that shop already uses, not ours.

| Shop | Price | Transaction |
|---|---|---|
| [rail402](https://github.com/tolgayayci/rail402)'s demo, a weather report | 0.001 USDC | [63fd6bbd…4fc9](https://stellar.expert/explorer/testnet/tx/63fd6bbd9dc6741b678687a3f65696a9a9c3e5099ecda6b57799757659d64fc9) |
| [Mooring](https://github.com/berkay1532/mooring)'s demo, a quote | 0.001 USDC | [9622a227…0444](https://stellar.expert/explorer/testnet/tx/9622a227eb44fb478ddfba28e1132e8194e126ec815565b43fe1d537769f0444) |
| [Nirium](https://github.com/nirium-protocol/nirium-pollar-adapter), market data | 0.05 USDC | [2fbd0931…a335](https://stellar.expert/explorer/testnet/tx/2fbd0931da4082989c6a6bee563560369c69cf66449dfd6fb6aa599f0576a335) |

The fourth, [encore402](https://github.com/encore402/encore402), accepts only ordinary Stellar accounts, so no smart-account wallet can pay it. The terminal said the payment wasn't confirmed, and the chain shows none.

A terminal also paid 0.25 USDC to [Accensa](https://github.com/accensa/passport402-example-seller)'s example seller ([f1ee0eba…62d3](https://stellar.expert/explorer/testnet/tx/f1ee0eba3b87ea7fb9e0489277ae67e60e2618a53ffab69a34fbdc8f93d862d3)). Accensa is our own project too, so it isn't counted above. Until 2026-12-29 this page listed it with the others by mistake.

## Contracts
Our own seller policy, on the live site: [`CALSMEJ52JJN3RNXN6OI2KUPGOCLSYSYS63Q7MG2R46NYCPBSI7XGPKD`](https://stellar.expert/explorer/testnet/contract/CALSMEJ52JJN3RNXN6OI2KUPGOCLSYSYS63Q7MG2R46NYCPBSI7XGPKD). Its code hash is `924dcfe86a16e73c53517e3d90d51ddf9abd4664802e500ee18295df86aa912c`, and building [`contracts/site-budget`](../contracts/site-budget/README.md) gives the same one.

Penny also uses these shared testnet contracts. We didn't deploy them; `pnpm run setup` checks they exist.

| | Contract |
|---|---|
| USDC (Stellar Asset Contract) | `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` |
| Smart account WASM (OpenZeppelin stellar-accounts v0.8.0) | hash `c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1` |
| Passkey (WebAuthn) verifier | `CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F` |
| Ed25519 verifier (device keys) | `CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4` |
| Spending-limit policy | `CC3CEYQAP6NPNFIYSWL5MVZRCPJZGWX4XO7WDEJOUVGO2FZX5OONYPA5` |
