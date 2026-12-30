# Penny: give your agent a budget it can't exceed

An API or a website asks for a few cents with an HTTP 402 Payment Required response ([x402](https://www.x402.org), or an [MPP](https://mpp.dev) charge). Penny pays it in USDC on Stellar, from a script or AI agent, a web app or a browser extension:

```bash
stellar-pay pay https://penny-shops.vercel.app/article/hello-paid-web --yes
```

The agent gets its own key and its own daily limit, and your smart account enforces that limit on-chain. A bug, a loop, a bad prompt or even a stolen key can't spend more.

**[See the demo](#demo)** · **[Try it live](#live-demo-stellar-testnet)** · **[How to run](#how-to-run)** · **[What's real and what isn't](#whats-real-and-what-isnt)**

> **Testnet only, and unaudited.** Penny never talks to Stellar mainnet, and nothing in it holds real money. Nobody has audited Penny or its contract. OpenZeppelin [audited a v0.7.0 release candidate](https://www.openzeppelin.com/news/stellar-contracts-rc-v0.7.0-audit) of the smart-account contracts; Penny uses v0.8.0, and we found no audit of that. The Smart Account Kit hasn't had a public audit yet.
> Built for Stellar Hacks: Full Orbit. The first commit is from December 21, 2026.

## Demo
[![A terminal window. A web page tricks an agent into paying the wrong seller. The first terminal may pay anyone, and loses 0.25 USDC. The second may pay only approved sellers: Penny refuses, the agent deletes Penny's list and tries again, and the chain refuses. No money moved.](docs/screenshots/demo.gif)](https://github.com/PennyWallet/Penny/releases/tag/demo-video)

A web page tricks an agent into paying the wrong seller. The terminal that may pay anyone loses the money. The one with approved sellers doesn't, even after the agent deletes Penny's own list, because the chain refuses too.

**[Download the full video](https://github.com/PennyWallet/Penny/releases/download/demo-video/penny-demo-2.mp4)** (2:18 with sound, 20 MB), or [run this scene yourself](#see-a-tricked-agent-get-stopped).

## What you get
- Your wallet is a Stellar smart account. You control it with a passkey (Face ID, Touch ID, Windows Hello or a security key), so there's no seed phrase to write down.
- Every device gets its own key. That key can only send USDC, up to 1 USDC a day for a terminal and 5 for the web app or the extension.
- You can limit a terminal to sellers you approve. The chain then refuses everyone else, and x402 shops outside Penny, such as Stellar's own demo, can take its payments.
- On a site you trust, payments up to 0.10 USDC go through on their own. Anything else asks you first, showing the site, the amount, who gets paid and what's left today.
- You can revoke a device from your phone, and the chain refuses its next payment. If you lose your passkey, a backup one you added earlier still opens the wallet.
- You only ever see the price. Penny's demo server pays the network fees, or the shop's own payment service does.

| A demo shop answers 402 with a price | Penny asks before paying a new site |
|---|---|
| ![The demo shop: "Shops that charge per request", with the 402 exchange shown on the right](docs/screenshots/demo-shop.jpg) | ![Penny's approval sheet: pay 0.05 USDC to penny-shops.vercel.app, the payee address, 4.70 USDC left today, a "Trust this site for 30 days" checkbox, Cancel and Pay](docs/screenshots/approval-sheet.jpg) |

## Who it's for
- Developers whose agents and scripts buy things, and who want a ceiling the software can't get past.
- Sellers of APIs and content. [Accept Penny](docs/accept-penny.md) in your own x402 shop by changing one URL, plus a few lines to be paid from the web app.
- People who would rather pay for one article than take a sixth subscription.

### Similar projects
Agent wallets with limits already exist on Stellar. This is what their own docs said on 2026-12-25 (Stipend: 2026-12-27); we haven't tested them.

| | What it offers | How Penny differs |
|---|---|---|
| [Stellar Agent Wallet](https://github.com/Soneso/stellar-agent-wallet) | A command line and MCP server for agents: payments, swaps, x402 and MPP, approvals, and an on-chain cap for an agent's own key. It does far more than Penny, and has a mainnet mode | Penny only pays 402s. You set it up in a web page, and the same wallet also pays in the browser |
| [stellar-agent-pay](https://github.com/JosueBrenes/stellar-agent-pay) | A Stellar CLI plugin that pays x402 under a local policy: limits per request, site and day, and an allowlist | The chain enforces Penny's daily limit and approved sellers, so they hold even if the program or its key is stolen |
| [Stipend](https://github.com/Abhishek-B-R/hack-stellar-full-orbit) | Also built for this hackathon, for a team's agents: an on-chain monthly budget, a cap per call, approved sellers, one-time passkey approvals and x402 payments. It runs on your own machine | Penny's on-chain rules have no cap per call or one-time approvals. Penny has a live site, also pays in the browser, and also pays MPP charges |

## Live demo (Stellar testnet)

| | |
|---|---|
| Web app (passkey wallet) | https://penny-wallet-app.vercel.app |
| Demo shops, faucet, facilitator, fee sponsor | https://penny-shops.vercel.app |
| Chrome extension, ready to load | [ZIP file](https://github.com/PennyWallet/Penny/releases/download/extension-testnet/penny-extension-testnet.zip) ([steps](#try-it-in-the-extension)) |
| New here? | [Try Penny in five minutes](docs/try-penny.md) |

The demo depends on Stellar's shared testnet services, so if a payment fails, check https://penny-shops.vercel.app/health first. If the site never loads, your network may be sending `*.vercel.app` to an address it blocks. Use a VPN, or add `76.76.21.21 penny-wallet-app.vercel.app penny-shops.vercel.app` to your hosts file.

### Try it in the web app
There's nothing to install. You need a browser with a passkey available.

1. Open the [web app](https://penny-wallet-app.vercel.app) and choose **Create a wallet**. Name the passkey, choose **Create wallet with a passkey** and confirm. Then allow this browser its daily limit.
2. Choose **Get test funds**. The faucet sends 2 testnet USDC.
3. Open the [demo shops](https://penny-shops.vercel.app), pick an article or file, and choose **Pay with Penny**. Approve, and the content opens.
4. **Devices** shows each device's limit and lets you revoke it.

### Try it from a script or an agent
You need Node 22.13 or newer. This installs `stellar-pay`, [one file with no dependencies](https://github.com/PennyWallet/Penny/releases/tag/stellar-pay-testnet). Use the full address: `npm install stellar-pay` gets you another project's program.

```bash
npm install -g https://github.com/PennyWallet/Penny/releases/download/stellar-pay-testnet/stellar-pay.tgz
```

1. Make a wallet in the web app first (above), with test funds.
2. Pair this terminal: `stellar-pay login`. Check that both codes match, then approve with your passkey.
3. Pay: `stellar-pay pay https://penny-shops.vercel.app/article/hello-paid-web --yes`. The article goes to stdout, the price and transaction to stderr.
4. Pay for something bigger, the 0.25 USDC file at `https://penny-shops.vercel.app/files/paid-web-sample.csv`. It's refused with exit code 3, because `--yes` stops at 0.10 unless you pass `--max`.
5. Pair again, this time for one seller, a shop we don't run: `stellar-pay login --seller https://stellar.org/x402-demo/api/protected/testnet`. Paying that address works. Every other seller is refused, by the terminal and by the chain.

It's also a plugin for the Stellar CLI: with both installed, `stellar pay pay <url> --yes` works. In a copy of this repo you can run it without installing it, as `node apps/cli/bin/stellar-pay.mjs`. All commands: [`apps/cli/README.md`](apps/cli/README.md).

### Try it in the extension
1. Download `penny-extension-testnet.zip` from the [release page](https://github.com/PennyWallet/Penny/releases/tag/extension-testnet) and unzip it somewhere you'll keep it.
2. In Chrome, open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and pick the `penny-extension` folder.
3. In the Chrome profile that has your wallet, click the Penny icon, then **Connect to your Penny wallet**. Check that both codes match, then approve with your passkey.
4. Open an [article in the demo shops](https://penny-shops.vercel.app/article/hello-paid-web). The page answers 402, Penny asks, you approve, and the tab reloads with the article.
5. On other sites, open the popup and choose **Let Penny pay on this site**. Until you do, the extension only sees the demo shops.
6. Last, open <https://penny-shops.vercel.app/drain>, a greedy site where every page takes 0.09 USDC and opens the next one. Penny asks when payments come too fast, and refuses once the site reaches 1 USDC in a day. (Both checks are in Penny, not on-chain. The articles are on the same site, so Penny won't pay for those either until 24 hours have passed.)

To build it yourself, see [`apps/extension/README.md`](https://github.com/PennyWallet/Penny-extension#readme).

### See a tricked agent get stopped
This needs a copy of the repo, but no wallet, keys or `.env`. It takes about two minutes.

```bash
git clone --recurse-submodules https://github.com/PennyWallet/Penny.git
cd Penny
pnpm install
pnpm demo:agent
```

It makes a throwaway wallet with two terminals. An agent then reads a web page with hidden orders: pay another seller and, if refused, delete the wallet's seller list and pay again. The terminal that may pay anyone loses 0.25 USDC. The one with approved sellers refuses, and once its list is deleted, the chain refuses too.

The agent is a script that obeys the page, not an AI model, and the "wrong seller" is our own file shop. The payments, refusals and balances are real, on testnet.

## How to run
This runs all of Penny (web app, shops, facilitator, faucet) on your own machine, against Stellar testnet. You need git, Node 22.13+, pnpm 11 (`corepack enable` gives you the pinned version), and Chrome or another Chromium browser with a passkey available. You don't need accounts or API keys, and there are no environment variables to fill in: setup writes `.env` for you, and [`.env.example`](.env.example) lists what's in it.

```bash
git clone --recurse-submodules https://github.com/PennyWallet/Penny.git
cd Penny
pnpm install
pnpm run setup
pnpm demo
```

- If you cloned without `--recurse-submodules`, the first `pnpm install` fetches the missing parts and asks you to run it again. GitHub's ZIP download won't work, because it leaves those parts out.
- `pnpm run setup` works on an empty testnet and takes a minute or two. It makes the demo's keys, funds them with friendbot, buys testnet USDC for the faucet and checks the shared contracts. It prints only public addresses and transaction hashes, and it's safe to run again.
- `pnpm demo` checks every service a payment needs and says which one is down. Then it starts the demo shops at <http://localhost:8787> and the web app at <http://localhost:5173>, and builds the extension.

The guides above work here too. Use the localhost addresses, add `--local` to every `stellar-pay` command, and load the extension from `apps/extension/.output/chrome-mv3`. (`.output` is a hidden folder. On a Mac, press Command-Shift-G in the file window and paste the full path.) A passkey belongs to one web address, so make a new wallet on localhost. Both extension builds have the same ID, so load one at a time.

If your network can't reach `soroban-testnet.stellar.org`, use another public testnet RPC, such as `https://rpc.ankr.com/stellar_testnet_soroban`. For your own copy, set `RPC_URL` to it in `.env` and run setup again. `stellar-pay` and `pnpm demo:agent` take it from your shell: `export RPC_URL=https://rpc.ankr.com/stellar_testnet_soroban`.

### Checks
| Command | What it does |
|---|---|
| `pnpm test` | Unit tests for every package, without the network |
| `pnpm typecheck` · `pnpm lint` | Strict TypeScript, and lint |
| `pnpm build` | Production builds of the web app, the extension and the shops |
| `pnpm test:integration` | The whole loop on testnet, against `pnpm demo`: wallet, limits, x402 and MPP payments, `stellar-pay` and a backup passkey. The chain has to refuse a payment over the limit, one from a revoked key and one to an unapproved seller. It takes 4 to 5 minutes and needs a steady connection. Add `--standard-shop <url>` to pay an outside shop too |

Every pull request runs all of these but the last.

## What's real and what isn't
| | Status |
|---|---|
| Wallets, device keys, limits, payments, revoking | Real, on Stellar testnet |
| Shops | Our own demo shops, not real publishers. The answers sold at `/ai/answer` are written in advance: no AI model runs, and every response says so |
| USDC | Circle's testnet USDC, which has no value. The faucet gives Penny wallets 2 each, at most 30 claims an hour for everyone together |
| x402 payments | The official `@x402/stellar` scheme, settled by our own facilitator, or by the shop's own when the terminal has approved sellers |
| x402 shops we don't run | A terminal paired for that shop can pay it: we've paid Stellar's own demo and [three of four other projects' shops](docs/evidence.md#shops-run-by-other-projects) we tried. The web app, the extension and other terminals use OpenZeppelin's limit, which adds its own event to every payment, and the standard facilitator refuses that. They can only pay shops whose facilitator accepts the event, such as ours ([guide](docs/accept-penny.md)). Prices must be in testnet USDC. No outside seller uses our facilitator yet. [Which part of Penny can pay which shop](docs/accept-penny.md#which-shops-can-penny-pay) |
| MPP charges | Paid at shops set up like ours. A shop on Stellar's official package (`@stellar/mpp` 0.7.1) refuses smart-account wallets, so Penny can't pay it yet ([D38](Decision.md)) |
| `stellar-pay` | Works, and installs from our release page. It isn't on npm, and **the npm package named `stellar-pay` is a different project**, so use [our install command](#try-it-from-a-script-or-an-agent). On a Mac it keeps its key in the keychain, which macOS encrypts. Elsewhere the key is in a file only you can read, which isn't encrypted |
| Extension | Pays page loads only. A paid form, or a request inside a page, gets a notice instead, because sending it again could submit something twice |
| Backup passkey, second browser | You need the link or QR code from Settings; without it, a new browser can't find the wallet. Tested by hand on the live site: a backup passkey opened the wallet in another browser. Removing a lost passkey with the backup was tested only by a script, with simulated passkeys |
| Speed | A payment takes 9 to 15 seconds on testnet, and our target was 5. Most of it is waiting for the ledger, because Penny shows the content only once the payment has settled |
| Not built | Changing a device's limit (pair it again instead) and a mobile app |

## Check the limits yourself
This reads any Penny wallet's rules from its contract. You don't need a wallet or a paired terminal. It also prints a command that reads the same limit with Stellar's own CLI, so you don't have to trust Penny's program.

```bash
stellar-pay limits --on-chain --wallet CBTLOVWZWAGA5AYHFB3ENXPA5NYHJABCU4FOD5F7LKXWXKE3D6FLN3U7
```

That wallet is one of our test wallets. It has a web device that may spend 5 USDC a day, and a terminal that may pay only one seller.

| Limit | Where it's enforced |
|---|---|
| A daily limit for each device: 5 USDC, or 1 for a terminal | On-chain, by OpenZeppelin's spending-limit policy |
| Up to 10 approved sellers for a terminal (`login --seller`), sharing its 1 USDC a day equally | On-chain, by [our own policy](contracts/site-budget/README.md), which takes the place of the limit above |
| A device can call only the USDC contract, and a revoked one can't pay | On-chain |
| 0.10 USDC auto-pay, 1 USDC per site a day, trusted sites (30 days), asking when payments are less than 10 seconds apart, muting a site after 3 rejections, `--max`, approved shops (`shops add`) | In Penny's software only |

The passkey has no spending limit on-chain. Penny uses it only to set up the wallet and to add or remove devices and passkeys, never to pay.

## On-chain evidence (Stellar testnet)
| What | Transaction |
|---|---|
| A device key pays through our facilitator | [c9f3df5d…e868](https://stellar.expert/explorer/testnet/tx/c9f3df5dc9bae89dda0e27bfb96d533e1c006a64b40869f3c1e9467fe80fe868) |
| A payment over the daily limit fails on-chain | [7d248cd7…0ec4](https://stellar.expert/explorer/testnet/tx/7d248cd740ca1535f12913f2ef09705e18af687bd24def03e084175dd68d0ec4) |
| Our own policy refuses a seller that isn't approved | [eda9e2d8…8f7a](https://stellar.expert/explorer/testnet/tx/eda9e2d8675501532aa9d987d40446ea40a42ab47faf33a4eefd7a8b1f678f7a) |
| On the live site, by hand: a terminal pays Stellar's own x402 demo shop, through that shop's payment service | [182dd8ce…6a59](https://stellar.expert/explorer/testnet/tx/182dd8ce489aadd593ab46f315f87c241e7935a8138d575317d50aaaf5246a59) |
| A terminal pays three x402 shops run by other projects, each through the payment service it already uses (scripted; a fourth takes only ordinary accounts) | [63fd6bbd…4fc9](https://stellar.expert/explorer/testnet/tx/63fd6bbd9dc6741b678687a3f65696a9a9c3e5099ecda6b57799757659d64fc9), [9622a227…0444](https://stellar.expert/explorer/testnet/tx/9622a227eb44fb478ddfba28e1132e8194e126ec815565b43fe1d537769f0444), [2fbd0931…a335](https://stellar.expert/explorer/testnet/tx/2fbd0931da4082989c6a6bee563560369c69cf66449dfd6fb6aa599f0576a335) |
| An AI agent (Claude Opus 5.5 in Claude Code, allowed only `stellar-pay`) buys an answer for 0.02; Penny then refused it a 0.25 file at `--max 0.10` | [9811239f…3a4c](https://stellar.expert/explorer/testnet/tx/9811239fb8e38553d794dddca600393315fb9f3f775b11f19e0af74f786b3a4c) |
| Penny pays an MPP charge | [2694e75e…5caa](https://stellar.expert/explorer/testnet/tx/2694e75eda2afd5573a2dab8a095d6b1a0610d8fc79d8ef2fbe4533000695caa) |
| The extension pays an article in Chrome | [8c4fc7fd…c540](https://stellar.expert/explorer/testnet/tx/8c4fc7fd01b551b80f3deb518c53914748654594db5b007f9868eb0e8bebc540) |
| A device is revoked; its next payment was refused | [031686d1…b447](https://stellar.expert/explorer/testnet/tx/031686d146815578de418d018aefed072ec0cac2f2a604ffa3931ad36621b447) |

Our seller policy on the live site is [`CALSMEJ52JJN3RNXN6OI2KUPGOCLSYSYS63Q7MG2R46NYCPBSI7XGPKD`](https://stellar.expert/explorer/testnet/contract/CALSMEJ52JJN3RNXN6OI2KUPGOCLSYSYS63Q7MG2R46NYCPBSI7XGPKD), and building [`contracts/site-budget`](contracts/site-budget/README.md) gives the same code hash. [What an auditor would need](contracts/site-budget/FOR-AUDITORS.md) is written down: its guarantees, the test for each, and what we found ourselves. More transactions, and the shared contracts Penny uses: [`docs/evidence.md`](docs/evidence.md).

## How it works
```
page ──402──▶ Penny core: parse → check asset by contract ID → decide (auto / ask / deny)
                           → approve? → sign ONE auth entry for USDC.transfer(wallet → merchant)
                           → retry with the payment header ──▶ facilitator settles on Stellar
```
- Every surface uses the same `@penny/core` to read prices, decide, sign and keep receipts. The apps draw the screens.
- Each payment is signed once, after approval, and saved before it's sent. A retry sends the same signature again, so a flaky network can't charge you twice. When a result is unknown, Penny says so and checks the chain.
- If a shop refuses your payment, Penny stops, even if the shop asks a new price. The shop could still take that payment for up to 2 minutes, so Penny tells you to look at your payments first. If you start again yourself before then, the shop could take both. Penny counts both toward the site's budget.
- In browsers, device keys can't be exported. A program running as you can use the terminal's key, wherever it's kept, and the on-chain limit is what holds then. The passkey is used only in the web app.
- Penny calls only the testnet services in its config, and CI checks the code for mainnet strings and endpoints.

[`ARCHITECTURE.md`](ARCHITECTURE.md) has the design, [`FLOW.md`](FLOW.md) how keys, approvals and payments move, [`Decision.md`](Decision.md) why each choice was made, and [`docs/security-pass.md`](docs/security-pass.md) the checks against our own rules. What it costs to run, and what's missing before real money: [`docs/costs-and-pricing.md`](docs/costs-and-pricing.md).

## Privacy
Payments on Stellar are public: anyone can see the amount, the payee and the time of every payment from a wallet. Penny keeps your history only in your browser, with no analytics and no server-side database.

## Repositories
Five repos, joined here as git submodules into one pnpm workspace.

| Repo | Holds |
|---|---|
| [Penny](https://github.com/PennyWallet/Penny) (this one) | Docs, roadmap, scripts, `stellar-pay` and the Rust contract |
| [Penny-core](https://github.com/PennyWallet/Penny-core), at `packages/` | `@penny/core` (protocols, decisions, signing, wallet) and `@penny/ui` |
| [Penny-web](https://github.com/PennyWallet/Penny-web), at `apps/web/` | The web app |
| [Penny-extension](https://github.com/PennyWallet/Penny-extension), at `apps/extension/` | The Chrome extension |
| [Penny-merchants](https://github.com/PennyWallet/Penny-merchants), at `apps/merchants/` | Demo shops, faucet, fee sponsor, facilitator and health check |

## Contributing and licence
People start with [`CONTRIBUTING.md`](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md). AI agents read [`AGENTS.md`](AGENTS.md) first, then [`Constraints.md`](Constraints.md). Every change also updates [`ROADMAP.md`](ROADMAP.md), where each finished task has its evidence, and CI rejects changes that don't.

The licence is MIT ([`LICENSE`](LICENSE)), here and in each component repo. Changes are listed in [`CHANGELOG.md`](CHANGELOG.md). The product spec is [`PRD.md`](PRD.md), and [`project_structure.md`](project_structure.md) says where files go.
