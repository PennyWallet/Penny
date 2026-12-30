# Changelog

All notable changes to Penny are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Task-by-task detail is in [`ROADMAP.md`](ROADMAP.md) §15.

## [Unreleased]

### Fixed

- When a shop refuses a payment and asks a new price, Penny stops, in the web app, the extension and the terminal. Approving the new price could pay twice. The web app no longer says "try again" there.

### Changed

- The docs say that npm's `stellar-pay` is another project, and the seller guide has a table of which shops Penny can pay.

## [v0.1.0-hackathon] - 2026-12-29

### Added

- GitHub Actions CI runs `cargo test --locked` for `contracts/site-budget` on every pull request in the hub.

- Passkey smart account on Stellar testnet with one device key per surface, each with a daily spending cap enforced on-chain.
- `@penny/core`: x402 payment pipeline, the `decide()` money gate (auto-pay, ask, deny), sign-once retry, receipts and pairing.
- Web app (PWA): onboarding, home, pay links (`/pay?url=`), device pairing and revoke, history, settings. Installs on iOS.
- MV3 extension: pays page-load x402 requests in one tap within its device key's cap.
- Demo merchants: paid article and files, testnet USDC faucet, fee sponsor (`/relay`), our own x402 facilitator, health check, and QR codes to pay from a phone.
- Live demo on Vercel: <https://penny-wallet-app.vercel.app> and <https://penny-shops.vercel.app>.
- "Night ledger" design with bundled Space Grotesk and JetBrains Mono fonts.
- MIT licence, Code of Conduct and contributing guide.
- `stellar-pay`: a command line that lets scripts and agents pay, under an on-chain limit of 1 USDC a day.
- Backup passkey with a recovery link, and a list of every passkey and device on the wallet, with a way to remove them.
- Any testnet x402 shop can use Penny's facilitator; seller guide and example shop.
- Measured costs, pricing ideas and the list of blockers before real money.
- The example shop can be paid from the web app, and the shops server survives dropped calls to Stellar's shared testnet services.
- MPP charges: the command line, web app and extension pay them at shops that accept smart accounts, and the demo shops sell an MPP-priced answer.
- Fixes: a second web app tab no longer fails the first tab's payment, clearing history no longer resets a site's daily limit, and two `stellar-pay` commands can't pay at once after a crash. The live `/relay` and `/rpc` limit each visitor.
- `stellar-pay shops`: an optional list of the only shops the terminal may pay.
- `pnpm demo:agent`: a web page tricks a scripted agent into paying the wrong seller, and the chain stops it. `stellar-pay` now says when the chain refused a payment, and exits with 3.
- A short form for people who tried Penny, and terminal steps in the five-minute guide.
- For an auditor of our seller policy: a page with its guarantees, the test for each and our own findings, six more tests, and a script that breaks the contract in 58 small ways to check that the tests notice.
- `stellar-pay limits --on-chain`: reads any Penny wallet's limits from its contract and says which checks aren't on-chain.
- `stellar-pay` installs with one command, as one file with no dependencies, from the project's release page.
- Clearer pairing: an open web app page moves to the new version by itself or offers to reload, and `stellar-pay` explains a wrong paste, an outdated page and a lost connection.
- A terminal with approved sellers can pay any standard x402 shop on Stellar testnet, such as Stellar's own demo, not only shops using our facilitator. Its sellers share the 1 USDC a day. `stellar-pay` says how to pair when a shop refuses the wallet.
- Such a terminal's storage rent is paid 90 days ahead, so shops with the default fee limit don't refuse its first payment, or one after a few quiet days.
- `pnpm run setup` and `pnpm demo:agent` name the service they can't reach and say what to try, instead of "fetch failed". So does `stellar-pay` when it can't reach Stellar, instead of "Could not read the rule on-chain".
- `pnpm demo:agent` works through another testnet RPC, set with `RPC_URL`, on networks that block the usual one.
- On a Mac, `stellar-pay` keeps a new terminal's key in the keychain, which macOS encrypts. Elsewhere it's still in a file only you can read.
- `stellar-pay pay --yes` stops when a shop refuses a payment and asks a new price, because the shop could still take the first one. It used to pay the new price if that was within `--max`.
- A shorter README. Every transaction we cite is in [`docs/evidence.md`](docs/evidence.md).
- A ready-made ZIP of the Chrome extension for the live testnet site.
- `contracts/site-budget`: a Rust policy that limits which sellers a device can pay and how much each can take, enforced on-chain.
- `stellar-pay login --seller`: a terminal that can pay only the sellers you approve with your passkey, enforced by that policy. Works on the live site.
- `stellar pay` works as a Stellar CLI plugin when `stellar-pay` is on the PATH.
- A clone without its submodules fetches them on the first `pnpm install`.
- Checks on pull requests in every component repo, and a private form for security and conduct reports.

### Fixed

- The demo faucet pays only real Penny wallets, at most 30 claims an hour in all, so made-up addresses can't empty it.
- Many requests at once from a trusted site could pass the site's daily budget and the 10-second rule; both are now checked again right before signing, across tabs too.
- A payment a site says it refused is now "Checking" until the chain shows what happened, and counts toward that site's budget meanwhile.
- After a redirect to another site, Penny no longer sends that site the caller's login or API key.
- A wallet name over about 24 letters made the browser refuse the passkey; the limit is now 24 bytes.
- The demo faucet refills itself instead of running out after a few visitors.
- Someone who opens a pay link without a wallet returns to it after creating one, with test funds; "Not enough money" offers test funds too.
- Switching wallets: Penny uses and lists only the current wallet's devices, and can't revoke another wallet's rule by mistake.
- A payment the site never answered is found on-chain and shown as paid or failed, instead of staying "Waiting".
- Hosted shops print `https://` URLs behind Vercel's proxy.
- Revoke: a failed chain read is no longer taken as proof that a device's rule is gone, and revoking again finishes one that was cut off.
- Changing devices asks for this wallet's passkey and refuses another wallet's.
- Web app: payments cut off by a closed tab are looked up at the next start; `/pay` shows only this visit's receipt and no longer says "Paid" when the site didn't deliver or confirm; the approval sheet shows what is left of today's limit; the address QR code is scannable on the dark theme.
- Extension: the popup can offer "Let Penny pay on this site" on sites outside the demo (`activeTab`).
- A payment no longer hangs when Stellar's Horizon server takes the connection and never answers, and the shops' payment check doesn't wait for it either.
- Two people who pay, create a wallet, add a device or ask for test funds at the same moment no longer block each other when two copies of the demo shops answer them.
- Faucet and `/relay` limits hold across server instances on a serverless host.
- Setup and `/relay` report an unreachable RPC as that, not as a missing contract or a foreign wallet.
- Extension: connecting takes effect at the next reload instead of after a minute; notices no longer follow the tab to other pages; an approval window that can't open is an error, not a "no".
