# Penny: give your agent a budget it can't exceed

> **Testnet only.** Penny never talks to Stellar mainnet, and nothing in it holds real money.
> **Unaudited.** Nobody has audited Penny. It builds on OpenZeppelin's smart-account contracts v0.8.0: OpenZeppelin [audited a v0.7.0 release candidate](https://www.openzeppelin.com/news/stellar-contracts-rc-v0.7.0-audit), and we found no audit of v0.8.0. The Smart Account Kit hasn't had a public audit yet.
> Built for Stellar Hacks: Full Orbit. Progress, with evidence for every finished task: [`ROADMAP.md`](ROADMAP.md).

**[Watch the demo video](https://github.com/PennyWallet/Penny/releases/tag/demo-video)** (1:58, recorded on the live testnet site; download the MP4 from that page).

An API or a website asks for a few cents with an HTTP 402 Payment Required response ([x402](https://www.x402.org), or an [MPP](https://mpp.dev) charge). Penny pays it in USDC on Stellar: from a script or AI agent, a web app or a browser extension.

```bash
stellar-pay pay https://penny-shops.vercel.app/article/hello-paid-web --yes
```

*(From a clone, `stellar-pay` is `node apps/cli/bin/stellar-pay.mjs`; it isn't on npm.)*

The agent gets its own key and its own daily limit. The smart account enforces that limit on-chain, so a bug, a loop, a bad prompt or even a stolen key can't spend more. You can switch the agent off from your phone.

- Your wallet is a Stellar smart account. You control it with a passkey (Face ID, Touch ID, Windows Hello or a security key), so there's no seed phrase to write down.
- A terminal's key can only send USDC, up to 1 USDC a day. The web app and the extension get 5 each.
- You can also choose who a terminal pays. The chain then refuses every other seller, and x402 shops outside Penny, such as Stellar's own demo, can take its payments.
- On a site you trust, payments up to 0.10 USDC go through on their own. Anything else asks you first, in a sheet that shows the site, the amount, who gets paid and what's left today.
- If you lose your passkey, a backup passkey you added earlier can still open the wallet and remove whatever was lost with it.
- To cut a device off, revoke it in the web app with your passkey. The chain refuses its next payment.
- Penny's demo server pays the network fees, so you only ever see the price.

| A demo shop answers 402 with a price | Penny asks before paying a new site |
|---|---|
| ![The demo shop: "Shops that charge per request", with the 402 exchange shown on the right](docs/screenshots/demo-shop.jpg) | ![Penny's approval sheet: pay 0.05 USDC to penny-shops.vercel.app, the payee address, 4.70 USDC left today, a "Trust this site for 30 days" checkbox, Cancel and Pay](docs/screenshots/approval-sheet.jpg) |

## Who it's for
- Developers whose agents and scripts buy things, and who want a ceiling the software can't get past.
- Sellers of APIs and content who want buyers that can pay a 402. [Accept Penny](docs/accept-penny.md) in your own shop by changing one URL, plus a few lines if you want to be paid from the web app.
- People who would rather pay for one article than take a sixth subscription, in the web app or the extension.

### Similar projects
Agent wallets with limits already exist on Stellar. This is what their own docs said on 2026-12-25 (Stipend: 2026-12-27); we haven't tested them.

| | What it offers | How Penny differs |
|---|---|---|
| [Stellar Agent Wallet](https://github.com/Soneso/stellar-agent-wallet) | A command line and MCP server for agents: payments, swaps, x402 and MPP, approvals, and smart accounts where an agent's own key has an on-chain cap. It does far more than Penny, and has a mainnet mode | Penny only pays 402s. You set it up in a web page, and the same wallet pays in the browser as well as the terminal |
| [stellar-agent-pay](https://github.com/JosueBrenes/stellar-agent-pay) | A Stellar CLI plugin that pays x402 under a local policy: per request, per site, per day, and an allowlist | Penny's daily limit and approved sellers are enforced by the chain, so they still hold if the program or its key is stolen |
| [Stipend](https://github.com/Abhishek-B-R/hack-stellar-full-orbit) | Expense control for a team's agents, also built for this hackathon: its own on-chain policy with a monthly budget, a cap per call and a list of approved sellers, one-time passkey approvals, and x402 payments. It runs on your own machine | Its on-chain rules also cover a cap per call and one-time approvals. Penny has a live site, pays from the browser as well as the terminal, and also pays MPP charges |

Penny also runs the [seller's side](docs/accept-penny.md). The web app, the extension and terminals that may pay anyone use OpenZeppelin's on-chain spending limit, which adds its own event to every payment. The standard x402 facilitator refuses that event, so we run one that accepts it. Terminals with approved sellers don't need it.

What it costs to run, who might pay for it, and what's missing before real money: [`docs/costs-and-pricing.md`](docs/costs-and-pricing.md).

## Live demo (Stellar testnet)

| | |
|---|---|
| Web app (passkey wallet) | https://penny-wallet-app.vercel.app |
| Demo shops, faucet, facilitator, `/relay` | https://penny-shops.vercel.app |
| Chrome extension, ready to load | [ZIP file](https://github.com/PennyWallet/Penny/releases/download/extension-testnet/penny-extension-testnet.zip) ([steps](#try-it-in-the-extension)) |
| New here? | [Try Penny in five minutes](docs/try-penny.md) |

It's testnet only, and it depends on Stellar's shared testnet services: if a payment fails, check https://penny-shops.vercel.app/health. How it's hosted: [Decision D25](Decision.md).

If the site never loads on your network, your DNS may send `*.vercel.app` to a Vercel address your network blocks. Use a VPN, or point both hosts at another Vercel edge address (`76.76.21.21 penny-wallet-app.vercel.app` and `76.76.21.21 penny-shops.vercel.app` in your hosts file).

### Try it in the web app
Nothing to install. You need a browser with a passkey available.

1. Open the [web app](https://penny-wallet-app.vercel.app), choose **Create a wallet**, type a name for the passkey, choose **Create wallet with a passkey**, and confirm. Then allow this browser its daily limit. The fees are paid for you.
2. Choose **Get test funds**. The demo faucet sends 2 testnet USDC.
3. Open the [demo shops](https://penny-shops.vercel.app) and pick an article or file. Its **Pay with Penny** link opens the web app's payment sheet; approve, and the content opens.
4. In **Devices**, you can see the web app's own limit and revoke a device.

### Get the code
The terminal isn't published yet, so it runs from a copy of this repo. The extension doesn't need this: there's a [ready-made ZIP](https://github.com/PennyWallet/Penny/releases/tag/extension-testnet). You need Node 22.13+, pnpm 11 (`corepack enable` gives you the pinned version) and git.

```bash
git clone --recurse-submodules https://github.com/PennyWallet/Penny.git
cd Penny
pnpm install
```

Cloned without `--recurse-submodules`? The first `pnpm install` fetches the missing parts, then asks you to run it again. A ZIP download won't work, because it leaves those parts out.

### Try it from a script or an agent
1. Make a wallet in the web app first (above), with test funds.
2. Pair this terminal: `node apps/cli/bin/stellar-pay.mjs login`. Check that the code matches the one in the web app, then approve with your passkey.
3. Pay: `node apps/cli/bin/stellar-pay.mjs pay https://penny-shops.vercel.app/article/hello-paid-web --yes`. The article goes to stdout; the price and transaction go to stderr.
4. Try something too expensive: the 0.25 USDC files are refused with exit code 3, because `--yes` stops at 0.10 unless you pass `--max`.

It also works as a Stellar CLI plugin, because the Stellar CLI runs any program on your PATH named `stellar-<name>`. Link ours once, from Penny's folder, into any folder on your PATH:

```bash
ln -s "$PWD/apps/cli/bin/stellar-pay.mjs" ~/.local/bin/stellar-pay
```

Then `stellar pay pay <url> --yes` works, and so do `stellar pay login` and `stellar pay balance`.

All commands: [`apps/cli/README.md`](apps/cli/README.md).

### Try it in the extension
1. Download `penny-extension-testnet.zip` from the [release page](https://github.com/PennyWallet/Penny/releases/tag/extension-testnet) and unzip it somewhere you'll keep it. To build it yourself instead, get the code (above) and run `pnpm --filter @penny/extension build:live`.
2. In Chrome, open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and pick the unzipped `penny-extension` folder, or `apps/extension/.output/chrome-mv3-live` if you built it. (`.output` is a hidden folder; on a Mac, press Command-Shift-G in the file window and paste the full path.) Its ID is fixed (`efghkpaamaajflddokelkoifbnekblel`), so the web app knows it.
3. In the Chrome profile that has your wallet, click the Penny icon, then **Connect to your Penny wallet**. Check that the 6-character code in the small window matches the one the web app shows, then approve with your passkey. The extension checks on-chain that its key was really added.
4. Open an [article in the demo shops](https://penny-shops.vercel.app/article/hello-paid-web). The page answers 402, Penny asks, you approve, and the tab reloads with the article.
5. To let Penny pay on other sites, open the popup there and choose **Let Penny pay on this site**. The extension only sees the demo shops until you do.
6. To see a greedy site get stopped, open <https://penny-shops.vercel.app/drain>. Every page takes 0.09 USDC and opens the next one. Penny asks when payments come too fast and refuses once the site reaches 1 USDC in a day. Do this last: the articles and files are on the same site, so Penny won't pay them until 24 hours have passed. These two limits are checks in Penny, not on-chain.

### See a tricked agent get stopped
After cloning and `pnpm install`, this needs no wallet, keys or `.env`:

```bash
pnpm demo:agent
```

It makes a throwaway testnet wallet with two terminals, then has an agent read a web page with hidden orders: pay another seller and, if refused, delete the wallet's seller list and pay again. The terminal that may pay anyone loses 0.25 USDC. The one with approved sellers refuses, and once its list is deleted the chain refuses too. It takes about two minutes.

The agent is a script that obeys the page, not an AI model, and the "wrong seller" is our own file shop. The payments, refusals and balances are real, on testnet.

## How to run
This runs all of Penny on your own machine (web app, shops, facilitator, faucet) against Stellar testnet. You need Node 22.13+, pnpm 11 (`corepack enable` gives you the pinned version), git, and Chrome (or another Chromium browser) with a passkey available. No accounts or API keys are needed.

```bash
git clone --recurse-submodules https://github.com/PennyWallet/Penny.git
cd Penny
pnpm install
pnpm run setup
pnpm demo
```

- `pnpm run setup` builds everything from an empty testnet:
  - creates the demo's own keys (facilitator, faucet, merchants);
  - funds them with friendbot;
  - adds USDC trustlines and buys testnet USDC for the faucet on the testnet DEX;
  - checks the shared contracts exist;
  - writes `.env`.

  It prints only public addresses and transaction hashes, takes a minute or two, and is safe to run again.
- `pnpm demo` checks what a payment needs (RPC, the x402 facilitator, the faucet's balance, the merchants' trustlines, the fee sponsor) and says which one is down. It then starts the demo shops at <http://localhost:8787>, the Penny web app at <http://localhost:5173>, and builds the extension.

The guides above work here too, with these changes:

| | Live | On your machine |
|---|---|---|
| Web app | https://penny-wallet-app.vercel.app | <http://localhost:5173> |
| Demo shops | https://penny-shops.vercel.app | <http://localhost:8787> |
| Terminal | `stellar-pay.mjs login` | `stellar-pay.mjs --local login`, and `--local` on every other command |
| Extension folder | `chrome-mv3-live` | `chrome-mv3`, which `pnpm demo` builds |

A passkey belongs to one web address, so a wallet made on the live site doesn't open on localhost. Make a new one there. Both extension builds have the same ID, so load one at a time.

### Checks
| Command | What it does |
|---|---|
| `pnpm test` | Unit tests for every package (no network) |
| `pnpm typecheck` · `pnpm lint` | Strict TypeScript and lint |
| `pnpm build` | Production builds of the web app, the extension (local and live) and the shops. CI runs it on every pull request |
| `pnpm demo:agent` | On the live testnet site: a web page tricks an agent into paying the wrong seller, and the chain stops it. Takes about two minutes |
| `pnpm test:integration` | Runs on testnet, against `pnpm demo`: creates a wallet, adds a device key with a 0.20 USDC/day limit, pays the article with x402 and an answer with MPP, shows that the chain refuses a 0.25 payment over the limit even when the client is told it fits, revokes the key, shows that the chain refuses that key too, pairs `stellar-pay` (which refuses a wallet rule with the wrong limit) and pays with it, checks that it refuses a shop that isn't approved, pairs another one with one approved seller and shows that the chain refuses any other, and recovers the wallet with a backup passkey. With `--standard-shop https://stellar.org/x402-demo/api/protected/testnet` it also pays Stellar's own demo shop. Takes 4 to 5 minutes and needs a steady connection |

## What's real and what isn't
| | Status |
|---|---|
| Passkey wallet (smart account), device keys, revoke | Real, on Stellar testnet |
| Command line (`stellar-pay`) | Real: paid on testnet from its own process. Its key file isn't encrypted. Not published to npm |
| Backup passkey and recovery link | Real, on Stellar testnet. The user added one on the live site and opened the wallet with it in another browser (2026-12-24). Removing a lost passkey or device with the backup was proven with software passkeys in a script. Without the saved link, the backup can't find the wallet |
| Daily limit per device (5 USDC; 1 USDC for the command line) | On-chain: OpenZeppelin spending-limit policy on the smart account. A terminal with approved sellers has our own policy instead (below) |
| Auto-pay limit (0.10), trusted sites (30 days), ask again within 10 s, mute after 3 rejections, 1 USDC per site per day | In Penny's client (same checks in every surface), not on-chain |
| Approved shops for the command line | In the terminal program, not on-chain, and off until you add the first shop (`stellar-pay shops add <address>`) |
| x402 payments | Real: the official `@x402/stellar` scheme, settled by the demo's own facilitator running in the merchants server |
| Fees | Paid by the demo server (`/relay` sponsors wallet transactions; the facilitator pays settlement). You never need XLM |
| USDC | Testnet USDC from Circle's testnet issuer, bought on the testnet DEX by `setup` and handed out by the demo faucet, to Penny wallets only: 2 USDC each, at most 30 claims an hour for everyone together. It has no value |
| Merchants | Demo shops, on the live site and run locally (articles, answers and a file). No real publisher |
| MPP (Machine Payments Protocol) charges | Real, from the command line, web app and extension, at shops set up like ours. A shop on Stellar's official MPP package (`@stellar/mpp` 0.7.1) refuses smart-account wallets, so Penny can't pay it yet. The official `mppx` library handles the messages and our facilitator checks and settles the transfer ([Decision D38](Decision.md)). Live on the demo shops since 2026-12-25 |
| The answers sold at `/ai/answer` | Written in advance. No AI model runs, and every response says so |
| Approved sellers for the command line, on-chain | Real: a terminal paired with `login --seller <paid page>` can pay only the sellers you approved, up to 10. They share its 1 USDC a day equally. Our own Rust policy enforces both ([`contracts/site-budget`](contracts/site-budget/README.md)). It is that terminal's only on-chain limit, and nobody has audited it ([Decision D48](Decision.md)). The web app and extension can pay any seller |
| Changing a device's daily limit, mobile app | Not built (planned, see `ROADMAP.md`). Every device keeps the limit it was added with |
| Opening your wallet from a second browser | Yes, with a link or QR code from Settings in the first browser (Decision D26). The new browser checks the wallet on-chain and asks for your passkey; a forged link is refused (testnet run 2026-12-22). The kit's indexer route is built too, but the shared testnet indexer has no deploy records for new wallets right now ([R5.14](ROADMAP.md)) |
| Paying other people's x402 sites | From a terminal paired for that shop (`login --seller`), yes: it pays through the shop's own payment service. We've paid Stellar's own demo shop, which we don't run. On the live site, a shop that keeps the x402 library's default fee limit still refuses a new terminal's first payment, until our shops server is redeployed ([R9.78](ROADMAP.md)). From the web app, the extension or any other terminal, only if the shop uses a facilitator that allows the spending-limit event, such as ours ([guide](docs/accept-penny.md)); Stellar's demo refuses those (`invalid_exact_stellar_payload_event_not_transfer`), and `stellar-pay` then says how to pair for it. A shop's price must be in testnet USDC. No outside seller uses our facilitator yet |

The extension only pays page loads (GET), and only for the top-level page. A paid form submission or in-page request gets a notice instead, because replaying those can submit something twice.

The Stellar SDK and the smart-account kit ship with mainnet defaults. Penny passes its own testnet Horizon and indexer instead (T26, T27) and never calls mainnet. The repo's CI checks for mainnet strings and endpoints.

Penny calls only the endpoints in its config: Soroban RPC, Horizon testnet, the kit's testnet indexer (only when connecting from a new browser), the demo's relayer and the merchants. If your network can't reach `soroban-testnet.stellar.org`, set `RPC_URL` to another public testnet RPC (for example `https://rpc.ankr.com/stellar_testnet_soroban`) and rerun `pnpm run setup`. Horizon is used by the official `@x402/stellar` client to estimate ledger time while building a payment. Penny doesn't rely on that answer, because it limits the signature's expiry itself ([Decision T26](Decision.md)).

A payment takes about 9 to 15 s on testnet. Our target was 5 s, and we missed it: 5 to 10 s of that is the merchant's facilitator waiting for the transaction to land in a ledger, since Penny shows the content only after it's settled. The approval window is ready in about 0.6 s (target 0.5 s). Details: [`docs/spike-notes.md`](docs/spike-notes.md).

## Check the limits yourself
Read any Penny wallet's rules from its contract. You don't need a wallet or a paired terminal:

```bash
node apps/cli/bin/stellar-pay.mjs limits --on-chain --wallet CB2PD22QKA6M5FRHWW3542Q4OM453CMMBHK6SYVEHCOQS4MCLR2CSAVY
```

For each device it prints the daily limit, what was spent and the approved sellers, then lists the checks that are only in Penny's software. It also prints a command that reads the same limit with Stellar's own CLI, so you don't have to trust Penny's program.

| Limit | Where it's enforced |
|---|---|
| Daily limit per device (5 USDC; 1 USDC for a terminal) | On-chain |
| Approved sellers (`login --seller`), and each one's share of the terminal's 1 USDC | On-chain, by our own unaudited policy, in place of the daily limit above |
| A device can call only the USDC contract; a revoked device can't pay | On-chain |
| `--max`, 0.10 USDC auto-pay, 1 USDC per site a day, trusted sites, approved shops, mute | In Penny's software only |

The passkey itself has no spending limit on-chain. Penny never uses it to pay, only to add and remove devices.

## On-chain evidence (Stellar testnet)
Look up any hash at `https://stellar.expert/explorer/testnet/tx/<hash>`.

| What | Transaction |
|---|---|
| A device key pays 0.01 USDC through our facilitator | `c9f3df5dc9bae89dda0e27bfb96d533e1c006a64b40869f3c1e9467fe80fe868` |
| Penny's own pipeline pays the article | `899d8dd6b227745443eda02219d9a25b85f080f179ae7290c366517956dcb80e` |
| Penny pays an MPP charge; sending the same payment again was refused | `2694e75eda2afd5573a2dab8a095d6b1a0610d8fc79d8ef2fbe4533000695caa` |
| A payment over the daily limit, forced past simulation, fails on-chain | `7d248cd740ca1535f12913f2ef09705e18af687bd24def03e084175dd68d0ec4` |
| Our own policy refuses a seller that isn't approved (failed transaction, error 4306) | `eda9e2d8675501532aa9d987d40446ea40a42ab47faf33a4eefd7a8b1f678f7a` |
| On the live site, by hand: a terminal paired for Stellar's own x402 demo shop pays it, through that shop's payment service | `182dd8ce489aadd593ab46f315f87c241e7935a8138d575317d50aaaf5246a59` |
| The same key, under the limit, succeeds (control) | `9f06e6481fcf9be858936961825554a7dac9480b1289f43277a418d4d55019ea` |
| `stellar-pay` pays the live site: an MPP answer, then an x402 article | `9ee119d2511adff568203d9541c520f216282e095d1ab0923e528d20efaea4df`, `01a312c9353b82f8b05e882a728b5cb430d4ca35e60c0c5ec55cb1d0df06623b` |
| An AI agent (Claude Opus 5.5, run through Claude Code with only `stellar-pay` allowed) buys an answer for 0.02; Penny then refused a 0.25 file at `--max 0.10` | `9811239fb8e38553d794dddca600393315fb9f3f775b11f19e0af74f786b3a4c` |
| Wallet deployed with fees paid by `/relay` | `eb2046f1664e79ea5ea337dead7cfbb26f36bde99e07080b20ae502951e6907a` |
| Integration run: wallet, then 0.10/day rule, faucet, article, revoke | `3020b00dd594ebc9a1859346c281f6979f69a71de01f735d4d6d46738b6fa378`, `15f6bc44f3e5b052197b80fef21168094bad2189ca1233aed1d1d89a8a7ce36e`, `f95dee0b74f1584de0fba8f0935f69da5138ad314ab58f6a8365dec5c0c5e544`, `3b0a286569aa63f9895aea2c8ec7ac1946263b7521fe061f3c0e4cfbbaf31ad2`, `0b7408402df2f41f29c68779d671ca49dee6826b50285802d5a24d6ee47a7dd9` |
| A device revoked, then its payment refused as "disconnected" | `031686d146815578de418d018aefed072ec0cac2f2a604ffa3931ad36621b447` |
| `stellar-pay` pairs, then pays an article with no prompt | `bc88a7a4380268916088228f41753dbd3ef9585b1c24ba61b966b46d7b837d86`, `ee03cbe545b2e8a918530158484af3fd32077c608008aefe89626b9eb8d233ff` |
| Our example shop, run as a separate project, is paid through our facilitator, from a script | `397ee8872d73be7ab8e6b498a71879d65bdaa1682582ccb5479cbc1cba96a66a` |
| The example shop is paid from the web app (a local run) | `aec4aa93f8e8cfae85b13a4588fc177501deae33cb35b5d4b161e38c3012e5f6` |
| A backup passkey is added, then removes the main one | `f1ca41307019e75982088b623795c949bb44d42352d12662d9c044e96e9b7210`, `081bfb735d3390140ecf36f3c281121c830de8868880ad6f9c37bede44ebf238` |
| By hand on the live site: an article paid 85 seconds after creating the wallet, then the 0.25 file from a QR code | `37d776b4ec87049f4b96fbf8c7ffaca9de9b98362990569f35c40e90622f69b3`, `f411ebe42f5fe2606ceeaf2afaccb84ac5c9ce824041bf0b17fc8f7e1a846ce1` |
| The extension pays a trusted site without asking, and stops a greedy site at 1 USDC (last payment before the refusal) | `36d233c5710aa06f2262f9a96ef1a7d9d02bb67be559d59d46634e88a77ecb76`, `7e566082fa2d302aee63c748a820e8ec66d1d3d2984669e1146b24e9b9713bac` |
| The published extension ZIP on the live site: payments for pages 9 and 10 of the greedy site; it refused page 11 at 0.95 of 1 USDC (scripted, simulated passkey) | `9edd92122b0b349fe4bc595f171cff70c3a74762419e6bea42e33d0fac3c8a2c`, `8a5de26c4332dd678c984062d89330457c032e428baf2ed78717a6b5cdb75506` |
| The extension pays an article in Chrome, after pairing with a passkey | `8c4fc7fd01b551b80f3deb518c53914748654594db5b007f9868eb0e8bebc540` |

More, with what each one showed: [`docs/spike-notes.md`](docs/spike-notes.md).

Penny also uses these shared testnet contracts. We didn't deploy them; `setup` checks they exist.

| | Contract |
|---|---|
| USDC (Stellar Asset Contract) | `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` |
| Smart account WASM (OpenZeppelin stellar-accounts v0.8.0) | hash `c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1` |
| Passkey (WebAuthn) verifier | `CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F` |
| Ed25519 verifier (device keys) | `CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4` |
| Spending-limit policy | `CC3CEYQAP6NPNFIYSWL5MVZRCPJZGWX4XO7WDEJOUVGO2FZX5OONYPA5` |

Our own seller policy, which we did deploy, is [`CALSMEJ52JJN3RNXN6OI2KUPGOCLSYSYS63Q7MG2R46NYCPBSI7XGPKD`](https://stellar.expert/explorer/testnet/contract/CALSMEJ52JJN3RNXN6OI2KUPGOCLSYSYS63Q7MG2R46NYCPBSI7XGPKD) on the live site. Its code hash is `924dcfe86a16e73c53517e3d90d51ddf9abd4664802e500ee18295df86aa912c`, and building [`contracts/site-budget`](contracts/site-budget/README.md) gives the same one.

## How it works
```
page ──402──▶ Penny core: parse → check asset by contract ID → decide (auto / ask / deny)
                           → approve? → sign ONE auth entry for USDC.transfer(wallet → merchant)
                           → retry with the payment header ──▶ facilitator settles on Stellar
```
- Every surface uses the same `@penny/core`: protocol parsing, the payment decision, signing and receipts. The apps draw the screens.
- Each payment is signed once, after approval, and the signed payload is saved before it's sent. A retry resends it rather than signing again, so a flaky network can't charge you twice. When a result is unknown, Penny says so and checks the chain.
- One case can still charge twice: a shop refuses your payment, then asks a new price, and you approve it. The shop could use the first payment too, until it expires (up to 2 minutes). Penny counts both toward the site's budget and checks the chain. On the command line, `--yes` approves the new price by itself when it's within `--max`.
- In browsers, device keys are non-extractable WebCrypto keys in the browser's own storage; the command line keeps its key in a file only you can read. The passkey is used only in the web app, to create the wallet and to add or revoke devices.

Details: [`ARCHITECTURE.md`](ARCHITECTURE.md) (design), [`FLOW.md`](FLOW.md) (how keys, approvals and payments move), [`Decision.md`](Decision.md) (why each choice), [`docs/security-pass.md`](docs/security-pass.md) (checks against our own rules).

## Privacy
Payments on Stellar are public. Anyone can see the amount, the payee and the time of every payment from a wallet. Penny itself keeps your history only in your browser: no analytics, no server-side database.

## Repositories
The code is split across five repos, joined here as git submodules into one pnpm workspace.

| Repo | Mounted at | Holds |
|---|---|---|
| [PennyWallet/Penny](https://github.com/PennyWallet/Penny) (hub) | `/` | Docs, `ROADMAP.md`, workspace config and lockfile, `scripts/` (setup, demo, integration), CI |
| [PennyWallet/Penny-core](https://github.com/PennyWallet/Penny-core) | `packages/` | `@penny/core` (protocols, decisions, signing, wallet) and `@penny/ui` |
| [PennyWallet/Penny-web](https://github.com/PennyWallet/Penny-web) | `apps/web/` | The web app (PWA) |
| [PennyWallet/Penny-extension](https://github.com/PennyWallet/Penny-extension) | `apps/extension/` | The Chrome extension (MV3) |
| [PennyWallet/Penny-merchants](https://github.com/PennyWallet/Penny-merchants) | `apps/merchants/` | Demo shops (x402 and MPP), faucet, fee sponsor (`/relay`), facilitator, health check |

## Contributing (people and AI agents)
- People: start with [`CONTRIBUTING.md`](CONTRIBUTING.md) (setup, where to open a pull request, ground rules) and the [Code of Conduct](CODE_OF_CONDUCT.md).
- AI agents: read [`AGENTS.md`](AGENTS.md) first, then [`Constraints.md`](Constraints.md).
- Every contribution updates [`ROADMAP.md`](ROADMAP.md) in the same change (task status, evidence, new tasks, progress counts, one update-log line). CI rejects changes that don't.

## Licence
MIT, see [`LICENSE`](LICENSE). Each component repo carries the same licence. Changes are listed in [`CHANGELOG.md`](CHANGELOG.md).

## Docs
[`PRD.md`](PRD.md) · [`ARCHITECTURE.md`](ARCHITECTURE.md) · [`ARCHITECTURE_ESSENTIALS.md`](ARCHITECTURE_ESSENTIALS.md) · [`ROADMAP.md`](ROADMAP.md) · [`project_structure.md`](project_structure.md) · [`Constraints.md`](Constraints.md) · [`Decision.md`](Decision.md) · [`FLOW.md`](FLOW.md)
