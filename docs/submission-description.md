**[See the demo](https://github.com/PennyWallet/Penny#demo):** a web page tricks an agent into paying the wrong seller. The chain refuses, even after the agent deletes Penny's own list of approved sellers.

## The problem
AI agents and scripts are starting to buy things. They call a paid API, it answers **HTTP 402 Payment Required** with a price, and the x402 protocol lets them pay a few cents in USDC on Stellar. But giving an agent a wallet means trusting it with everything inside. A bug, a loop or a trick prompt can empty it.

## How it works
Penny gives each agent its own key with its own daily budget. You can also choose which sellers it may pay. The blockchain enforces both, so they hold even if the agent is tricked or its key is stolen.

1. Create a wallet in the web app with a passkey (Face ID, Touch ID or Windows Hello). It's a Stellar smart account, so there's no seed phrase.
2. Pair a terminal with `stellar-pay login --seller <paid page>`. Your passkey approves that seller, and the approval is stored on-chain.
3. The agent runs `stellar-pay pay <url> --yes`. Penny reads the price, checks that the asset is USDC by its contract ID, signs one payment and prints the content.
4. If the payment is over the budget, or goes to a seller you didn't approve, it's refused.
5. Revoke the terminal in the web app, and its next payment is refused too.

## Key features
- **Limits on-chain, for each device:** 1 USDC a day for a terminal, 5 for the web app and the Chrome extension.
- **Approved sellers:** our own Soroban policy, written in Rust, lets a terminal pay only the sellers you chose, up to 10.
- **Pays shops we don't run:** a Penny terminal paid Stellar's own x402 demo, and four of the five other projects' shops we tried. Nothing was changed on their side.
- **One wallet, three places:** terminal, web app and Chrome extension, each with its own key. In the browser, small payments on sites you trust go through on their own, and the rest ask you first.
- **Backup passkey:** if you lose the first one, a second one you added earlier opens the wallet, using the recovery link you saved.
- **No network fees for you:** our server covers them, or the shop's own facilitator does.
- **For sellers:** an x402 shop can also take payments from the web app and the extension by pointing at our facilitator. [Here's how](https://github.com/PennyWallet/Penny/blob/main/docs/accept-penny.md).

## What's different
Other projects limit what an agent can spend too. With Penny:
- You set it up in a web page with a passkey, and there's nothing to host.
- The wallet your agent uses also pays in your own browser.
- The on-chain seller list works with ordinary x402 shops. OpenZeppelin's on-chain spending limit adds an event to every payment, and the standard x402 facilitator refuses that. Our policy adds none, so the payment goes through.

## Try it
It runs on testnet, so the money is pretend.

**In the browser, with nothing to install:** create a wallet in the [web app](https://penny-wallet-app.vercel.app) and get test funds, then buy an article in the [demo shops](https://penny-shops.vercel.app).

**From a terminal:** [install it with one command, then pay](https://github.com/PennyWallet/Penny#try-it-from-a-script-or-an-agent).

**From source:** [five commands](https://github.com/PennyWallet/Penny#how-to-run), ending with `pnpm demo`.

## Proof on Stellar testnet
| What happened | Transaction |
|---|---|
| By hand on the live site: new wallet, test funds and a paid article in 85 seconds | [37d776b4…69b3](https://stellar.expert/explorer/testnet/tx/37d776b4ec87049f4b96fbf8c7ffaca9de9b98362990569f35c40e90622f69b3) |
| A payment over the daily limit, refused by the chain | [7d248cd7…0ec4](https://stellar.expert/explorer/testnet/tx/7d248cd740ca1535f12913f2ef09705e18af687bd24def03e084175dd68d0ec4) |
| A payment to a seller that wasn't approved, refused by our policy | [eda9e2d8…8f7a](https://stellar.expert/explorer/testnet/tx/eda9e2d8675501532aa9d987d40446ea40a42ab47faf33a4eefd7a8b1f678f7a) |
| A terminal pays Stellar's own x402 demo shop | [182dd8ce…6a59](https://stellar.expert/explorer/testnet/tx/182dd8ce489aadd593ab46f315f87c241e7935a8138d575317d50aaaf5246a59) |
| A terminal pays shops run by four other projects | [63fd6bbd…4fc9](https://stellar.expert/explorer/testnet/tx/63fd6bbd9dc6741b678687a3f65696a9a9c3e5099ecda6b57799757659d64fc9), [9622a227…0444](https://stellar.expert/explorer/testnet/tx/9622a227eb44fb478ddfba28e1132e8194e126ec815565b43fe1d537769f0444), [2fbd0931…a335](https://stellar.expert/explorer/testnet/tx/2fbd0931da4082989c6a6bee563560369c69cf66449dfd6fb6aa599f0576a335), [f1ee0eba…62d3](https://stellar.expert/explorer/testnet/tx/f1ee0eba3b87ea7fb9e0489277ae67e60e2618a53ffab69a34fbdc8f93d862d3) |
| An AI agent, allowed to use only `stellar-pay`, buys an answer for 0.02 USDC | [9811239f…3a4c](https://stellar.expert/explorer/testnet/tx/9811239fb8e38553d794dddca600393315fb9f3f775b11f19e0af74f786b3a4c) |
| A device is revoked. Its next payment was refused | [031686d1…b447](https://stellar.expert/explorer/testnet/tx/031686d146815578de418d018aefed072ec0cac2f2a604ffa3931ad36621b447) |

Our contract, the seller policy: [CALSMEJ52JJN3RNXN6OI2KUPGOCLSYSYS63Q7MG2R46NYCPBSI7XGPKD](https://stellar.expert/explorer/testnet/contract/CALSMEJ52JJN3RNXN6OI2KUPGOCLSYSYS63Q7MG2R46NYCPBSI7XGPKD). [All the evidence](https://github.com/PennyWallet/Penny/blob/main/docs/evidence.md).

## Tech stack
- **Contracts:** OpenZeppelin smart accounts with passkeys (through Smart Account Kit), OpenZeppelin's spending-limit policy, and our own policy in Rust with `soroban-sdk` 30.
- **Payments:** the official `@x402/stellar` package, our own x402 facilitator, MPP charges through `mppx`, and the Stellar JavaScript SDK 17.4.
- **Apps:** TypeScript, React and Vite for the web app, WXT for the Chrome extension, Hono for the shops and the facilitator.
- **Tests:** 623 unit tests, 25 contract tests, and a script that runs the whole loop on testnet.

## Hackathon requirements
- **Open source:** [github.com/PennyWallet/Penny](https://github.com/PennyWallet/Penny), MIT license.
- **Runs on Stellar:** testnet, with the contract and transactions above.
- **Run instructions:** above, and under [How to run](https://github.com/PennyWallet/Penny#how-to-run) in the README.
- **Unfinished or mocked:** it's testnet only, and nobody has audited it. The shops on the demo site are ours, and the answers sold at `/ai/answer` are written in advance. Auto-pay, trusted sites and the budget per site are checked in Penny's software, not on-chain. A payment takes 9 to 17 seconds. Penny can't yet pay shops that use Stellar's official MPP package, because it refuses smart-account wallets.
